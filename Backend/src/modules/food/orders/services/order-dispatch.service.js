import mongoose from 'mongoose';
import { FoodOrder, FoodSettings } from '../models/order.model.js';
import { FoodRestaurant } from '../../restaurant/models/restaurant.model.js';
import { FoodDeliveryPartner } from '../../delivery/models/deliveryPartner.model.js';
import { FoodDeliveryCashDeposit } from '../../delivery/models/foodDeliveryCashDeposit.model.js';
import { FoodDeliveryCashLimit } from '../../admin/models/deliveryCashLimit.model.js';
import { ValidationError, NotFoundError } from '../../../../core/auth/errors.js';
import { logger } from '../../../../utils/logger.js';
import { getIO, rooms } from '../../../../config/socket.js';
import { addOrderJob } from '../../../../queues/producers/order.producer.js';
import { notifyAdminsSafely } from '../../../../core/notifications/firebase.service.js';
import {
  buildDeliverySocketPayload,
  buildOrderIdentityFilter,
  haversineKm,
  notifyOwnerSafely,
  notifyOwnersSafely,
} from './order.helpers.js';
import {
  getActiveZoneById,
  isPartnerInsideZone,
  detectZoneIdForPoint,
  isPointInZonePolygon,
} from '../../utils/zoneGeo.js';

/** Never offer a job farther than this, even inside a large/misdrawn zone. */
const HARD_MAX_OFFER_DISTANCE_KM = 40;

async function filterPartnersByCashLimit(partners = [], options = {}) {
  if (!Array.isArray(partners) || partners.length === 0) return [];
  const requiredAmount = Math.max(0, Number(options.requiredAmount || 0));
  const allowOverLimitFallback = options.allowOverLimitFallback !== false;

  const limitDoc = await FoodDeliveryCashLimit.findOne({ isActive: true })
    .sort({ createdAt: -1 })
    .lean();
  const totalCashLimit = Number(limitDoc?.deliveryCashLimit || 0);

  // Treat missing/non-positive setting as "no cap" to avoid blocking all dispatch.
  if (!Number.isFinite(totalCashLimit) || totalCashLimit <= 0) {
    return partners.map((p) => ({
      ...p,
      availableCashLimit: Number.MAX_SAFE_INTEGER,
      allowOverLimit: false,
      requiredCashForOrder: requiredAmount,
    }));
  }

  const partnerIds = partners
    .map((p) => p?.partnerId || p?._id)
    .filter(Boolean)
    .map((id) => new mongoose.Types.ObjectId(String(id)));

  if (partnerIds.length === 0) return [];

  const [cashAgg, depositsAgg] = await Promise.all([
    FoodOrder.aggregate([
      {
        $match: {
          'dispatch.deliveryPartnerId': { $in: partnerIds },
          orderStatus: 'delivered',
          'payment.method': 'cash',
        },
      },
      {
        $group: {
          _id: '$dispatch.deliveryPartnerId',
          grossCashCollected: { $sum: { $ifNull: ['$pricing.total', 0] } },
        },
      },
    ]),
    FoodDeliveryCashDeposit.aggregate([
      {
        $match: {
          deliveryPartnerId: { $in: partnerIds },
          status: 'Completed',
        },
      },
      {
        $group: {
          _id: '$deliveryPartnerId',
          depositedCash: { $sum: { $ifNull: ['$amount', 0] } },
        },
      },
    ]),
  ]);

  const grossCashByPartner = new Map(
    (cashAgg || []).map((row) => [String(row._id), Number(row.grossCashCollected || 0)]),
  );
  const depositedByPartner = new Map(
    (depositsAgg || []).map((row) => [String(row._id), Number(row.depositedCash || 0)]),
  );

  const withCapacity = partners.map((p) => {
    const partnerId = String(p?.partnerId || p?._id || '');
    if (!partnerId) return null;
    const grossCash = grossCashByPartner.get(partnerId) || 0;
    const depositedCash = depositedByPartner.get(partnerId) || 0;
    const cashInHand = Math.max(0, grossCash - depositedCash);
    const availableCashLimit = Math.max(0, totalCashLimit - cashInHand);
    return {
      ...p,
      availableCashLimit,
      allowOverLimit: false,
      requiredCashForOrder: requiredAmount,
    };
  }).filter(Boolean);

  // Base block: riders with zero available limit should not receive fresh offers.
  const baseEligible = withCapacity.filter((p) => Number(p.availableCashLimit || 0) > 0);
  if (baseEligible.length === 0) return [];

  if (requiredAmount <= 0) return baseEligible;

  const sufficient = baseEligible.filter(
    (p) => Number(p.availableCashLimit || 0) >= requiredAmount,
  );
  if (sufficient.length > 0) return sufficient;

  if (!allowOverLimitFallback) return [];

  // Fallback: keep order moving by offering to highest available-limit riders.
  return baseEligible
    .slice()
    .sort((a, b) => Number(b.availableCashLimit || 0) - Number(a.availableCashLimit || 0))
    .map((p) => ({
      ...p,
      allowOverLimit: true,
    }));
}

/** A rider whose last GPS ping is older than this is not treated as "nearby". */
const STALE_GPS_MS = 30 * 60 * 1000;

/**
 * Online, approved riders inside the restaurant's service zone whose live GPS is
 * within `maxKm` of the restaurant, nearest first. Riders in another zone/city,
 * riders without a recent GPS fix, and riders in `excludeIds` are never returned.
 */
async function listNearbyOnlineDeliveryPartners(
  restaurantId,
  {
    maxKm = 5,
    limit = 25,
    requiredAmount = 0,
    allowOverLimitFallback = true,
    zoneId = null,
    excludeIds = [],
  } = {},
) {
  const rId = (restaurantId?._id || restaurantId).toString();
  const restaurant = await FoodRestaurant.findById(rId)
    .select('location zoneId')
    .lean();

  const [rLng, rLat] = restaurant?.location?.coordinates?.length === 2
    ? restaurant.location.coordinates
    : [null, null];

  // Without the restaurant pin we cannot measure "nearby" at all.
  if (rLat == null || rLng == null) {
    logger.warn(`listNearbyOnlineDeliveryPartners: restaurant ${rId} has no GPS location; skipping partner search`);
    return { restaurant: restaurant || null, partners: [] };
  }

  // Prefer zone from restaurant GPS so a wrong restaurant.zoneId cannot leak cross-city.
  const gpsZoneId = await detectZoneIdForPoint(rLat, rLng);
  const resolvedZoneId =
    gpsZoneId || String(zoneId || restaurant?.zoneId || '').trim() || null;
  const zoneDoc = resolvedZoneId ? await getActiveZoneById(resolvedZoneId) : null;

  // Without a service zone we must not broadcast globally (cross-city leak).
  if (!zoneDoc) {
    logger.warn(
      `listNearbyOnlineDeliveryPartners: no zone for restaurant ${rId}; skipping partner search`,
    );
    return { restaurant: restaurant || null, partners: [] };
  }

  // If restaurant pin is outside the resolved zone polygon, do not dispatch.
  if (!isPointInZonePolygon(rLat, rLng, zoneDoc.coordinates || [])) {
    logger.warn(
      `listNearbyOnlineDeliveryPartners: restaurant ${rId} GPS outside zone ${resolvedZoneId}; skipping`,
    );
    return { restaurant: restaurant || null, partners: [] };
  }

  const allowedStatuses =
    process.env.NODE_ENV === 'production' ? ['approved'] : ['approved', 'pending'];
  const offerRadiusKm = Math.min(
    Math.max(Number(maxKm) || 5, 0.5),
    HARD_MAX_OFFER_DISTANCE_KM,
  );
  const excluded = new Set((excludeIds || []).map(String));

  const online = await FoodDeliveryPartner.find({
    availabilityStatus: 'online',
    status: { $in: allowedStatuses },
    lastLat: { $ne: null },
    lastLng: { $ne: null },
    lastLocationAt: { $gte: new Date(Date.now() - STALE_GPS_MS) },
  })
    .select('_id status lastLat lastLng lastLocationAt name')
    .lean();

  const scored = [];
  for (const p of online || []) {
    if (excluded.has(String(p._id))) continue;
    if (!isPartnerInsideZone(p, zoneDoc)) continue;
    const d = haversineKm(rLat, rLng, p.lastLat, p.lastLng);
    if (!Number.isFinite(d) || d > offerRadiusKm) continue;
    scored.push({
      partnerId: p._id,
      distanceKm: Math.round(d * 10) / 10,
      status: p.status,
    });
  }

  if (scored.length === 0) {
    logger.info(
      `[Dispatch] No online riders with fresh GPS within ${offerRadiusKm}km of restaurant ${rId} (zone ${resolvedZoneId}).`,
    );
    return { restaurant: restaurant || null, partners: [] };
  }

  scored.sort((a, b) => a.distanceKm - b.distanceKm);
  const picked = scored.slice(0, Math.max(1, limit));

  const cashEligibleFinal = await filterPartnersByCashLimit(picked, {
    requiredAmount,
    allowOverLimitFallback,
  });
  // filterPartnersByCashLimit may re-sort (over-limit fallback): keep nearest first.
  cashEligibleFinal.sort((a, b) => (a.distanceKm || 0) - (b.distanceKm || 0));
  return { restaurant: restaurant || null, partners: cashEligibleFinal };
}

export async function getDispatchSettings() {
  const setting = await FoodSettings.findOne({ key: "dispatch" }).lean();
  return { dispatchMode: setting?.dispatchMode || "manual" };
}

export async function updateDispatchSettings(dispatchMode, adminId) {
  const mode = dispatchMode === "auto" ? "auto" : "manual";
  await FoodSettings.findOneAndUpdate(
    { key: "dispatch" },
    {
      $set: {
        dispatchMode: mode,
        updatedBy: { role: "ADMIN", adminId, at: new Date() },
      },
    },
    { upsert: true, new: true },
  );
  return { dispatchMode: mode };
}

/* ------------------------------------------------------------------ */
/*  Auto-dispatch: offer the order to riders near the restaurant,      */
/*  widen the circle step by step, then hand it to the admin.          */
/* ------------------------------------------------------------------ */

/**
 * Each step offers the order to riders within `radiusKm` of the restaurant and
 * waits `waitMs` for one of them to accept before the next step.
 *   batch: N     -> the N nearest riders who have not been offered yet
 *   batch: 'all' -> every rider in range (riders offered before are pinged again)
 * If nobody accepts after the last step, the admin is alerted to assign manually.
 * Total time before the admin alert: about 3.5 minutes.
 */
const DISPATCH_STEPS = [
  { radiusKm: 3, batch: 3, waitMs: 45_000 },
  { radiusKm: 5, batch: 5, waitMs: 45_000 },
  { radiusKm: 8, batch: 'all', waitMs: 60_000 },
  { radiusKm: 12, batch: 'all', waitMs: 60_000 },
];
/** A step that found nobody in range moves on after this, not the full wait. */
const EMPTY_STEP_WAIT_MS = 15_000;
/** A dispatch lock older than this is left over from a crash and is ignored. */
const DISPATCH_LOCK_STALE_MS = 2 * 60 * 1000;
const DISPATCHABLE_STATUSES = ['ready_for_pickup', 'ready', 'picked_up'];

/**
 * Run the next hunt step later. Uses the BullMQ queue when Redis is up, and an
 * in-process timer otherwise, so the hunt never stalls without Redis.
 */
async function scheduleDispatchCheck(orderId, attempt, delayMs, huntStartedAt) {
  const data = {
    action: 'DISPATCH_TIMEOUT_CHECK',
    orderMongoId: orderId,
    orderId,
    attempt,
    huntStartedAt: huntStartedAt ? new Date(huntStartedAt).getTime() : null,
  };
  const job = await addOrderJob(data, {
    delay: delayMs,
    jobId: `dispatch-${orderId}-${data.huntStartedAt || 0}-${attempt}`,
  });
  if (job) return;

  const timer = setTimeout(() => {
    processDispatchTimeout(orderId, null, data).catch((err) =>
      logger.error(`[Dispatch] timer step ${attempt} for ${orderId} failed: ${err?.message || err}`),
    );
  }, delayMs);
  timer.unref?.();
}

/** Drop riders who already carry the maximum number of concurrent orders. */
async function dropBusyPartners(partners = []) {
  if (!partners.length) return [];
  const limitDoc = await FoodDeliveryCashLimit.findOne({ isActive: true })
    .sort({ createdAt: -1 })
    .select('maxConcurrentOrders')
    .lean();
  const maxConcurrent = Math.min(5, Math.max(1, Number(limitDoc?.maxConcurrentOrders ?? 1)));
  const ids = partners.map((p) => new mongoose.Types.ObjectId(String(p.partnerId)));
  const activeAgg = await FoodOrder.aggregate([
    {
      $match: {
        'dispatch.deliveryPartnerId': { $in: ids },
        'dispatch.status': 'accepted',
        orderStatus: { $in: ['preparing', 'ready_for_pickup', 'picked_up'] },
      },
    },
    { $group: { _id: '$dispatch.deliveryPartnerId', count: { $sum: 1 } } },
  ]);
  const active = new Map((activeAgg || []).map((r) => [String(r._id), Number(r.count || 0)]));
  return partners.filter((p) => (active.get(String(p.partnerId)) || 0) < maxConcurrent);
}

/** Socket event + push notification to each target rider. */
async function sendOfferToPartners(order, targets) {
  const io = getIO();
  const payload = buildDeliverySocketPayload(order, order.restaurantId);
  if (io) {
    for (const p of targets) {
      const roomName = rooms.delivery(p.partnerId);
      const eventPayload = { ...payload, pickupDistanceKm: p.distanceKm };
      io.to(roomName).emit('new_order', eventPayload);
      io.to(roomName).emit('new_order_available', eventPayload);
    }
  }
  try {
    await notifyOwnersSafely(
      targets.map((p) => ({ ownerType: 'DELIVERY_PARTNER', ownerId: String(p.partnerId) })),
      {
        title: '🛵 New Delivery Request!',
        body: `New order #${order.order_id || order._id} is waiting near you. Tap to view and accept!`,
        sound: 'default',
        channelId: 'delivery_orders',
        sendToAllDevices: true,
        data: {
          type: 'new_order',
          orderId: order.order_id || order._id.toString(),
          orderMongoId: order._id.toString(),
          link: '/food/delivery',
        },
      },
    );
  } catch (err) {
    logger.warn(`[Dispatch] push to riders failed for ${order._id}: ${err?.message || err}`);
  }
}

/** Nobody accepted after every step: flag the order and alert the admins once. */
async function escalateToAdmin(order) {
  const flagged = await FoodOrder.findOneAndUpdate(
    {
      _id: order._id,
      'dispatch.status': 'unassigned',
      'dispatch.manualAssignRequired': { $ne: true },
    },
    { $set: { 'dispatch.manualAssignRequired': true, 'dispatch.adminAlertedAt': new Date() } },
    { new: true },
  ).lean();
  if (!flagged) return;

  const orderMongoId = order._id.toString();
  const orderDisplayId = order.order_id || orderMongoId;
  const restaurantName = order.restaurantId?.restaurantName || order.restaurantId?.name || '';
  const offeredCount = new Set(
    (flagged.dispatch?.offeredTo || []).map((o) => String(o.partnerId)),
  ).size;
  logger.warn(
    `[Dispatch] Order ${orderMongoId} not accepted by any rider (${offeredCount} offered). Admin must assign manually.`,
  );

  const alert = {
    orderId: orderMongoId,
    orderMongoId,
    orderDisplayId,
    restaurantName,
    offeredCount,
    adminAlertedAt: flagged.dispatch?.adminAlertedAt,
  };
  const io = getIO();
  if (io) {
    io.to(rooms.admin()).emit('admin_dispatch_needs_manual', alert);
    io.to(rooms.admin()).emit('admin_dispatch_updated', {
      ...alert,
      status: 'unassigned',
      deliveryPartnerId: null,
      reason: 'No delivery partner accepted',
    });
  }

  try {
    await notifyAdminsSafely({
      title: '⚠️ No rider accepted the order',
      body: `Order #${orderDisplayId}${restaurantName ? ` (${restaurantName})` : ''}: no delivery partner accepted${offeredCount ? ` after offering ${offeredCount}` : ''}. Please assign one manually.`,
      sound: 'default',
      channelId: 'admin_orders',
      sendToAllDevices: true,
      data: {
        type: 'dispatch_manual_required',
        orderId: orderMongoId,
        orderMongoId,
        link: `/admin/food/orders/all?orderId=${orderMongoId}`,
        targetUrl: `/admin/food/orders/all?orderId=${orderMongoId}`,
      },
    });
  } catch (err) {
    logger.warn(`[Dispatch] admin push failed for ${orderMongoId}: ${err?.message || err}`);
  }
}

/**
 * Run one step of the auto-dispatch hunt. Called with no attempt when an order
 * becomes ready (starts the hunt; ignored if a hunt already ran), and by the
 * scheduled check with the next attempt number. Every step is idempotent: a
 * duplicate or stale check finds nothing to update and does nothing.
 */
export async function tryAutoAssign(orderId, options = {}) {
  const settings = await getDispatchSettings();
  if (settings.dispatchMode !== 'auto') {
    logger.info(`tryAutoAssign: Skipping auto-assign for order ${orderId} because dispatchMode is '${settings.dispatchMode}' (manual admin assignment mode active).`);
    return null;
  }

  const attempt = Math.max(1, Number(options.attempt) || 1);
  const now = Date.now();

  const stepFilter = [];
  if (attempt === 1) {
    stepFilter.push({
      $or: [{ 'dispatch.huntAttempt': { $exists: false } }, { 'dispatch.huntAttempt': { $lte: 0 } }],
    });
  } else {
    stepFilter.push({ 'dispatch.huntAttempt': attempt - 1 });
    if (options.huntStartedAt) {
      stepFilter.push({ 'dispatch.huntStartedAt': new Date(Number(options.huntStartedAt)) });
    }
  }
  stepFilter.push({
    $or: [
      { 'dispatch.dispatchingAt': { $exists: false } },
      { 'dispatch.dispatchingAt': null },
      { 'dispatch.dispatchingAt': { $lt: new Date(now - DISPATCH_LOCK_STALE_MS) } },
    ],
  });

  const order = await FoodOrder.findOneAndUpdate(
    {
      _id: new mongoose.Types.ObjectId(String(orderId)),
      orderType: 'delivery',
      orderStatus: { $in: DISPATCHABLE_STATUSES },
      'dispatch.status': 'unassigned',
      'dispatch.manualAssignRequired': { $ne: true },
      $and: stepFilter,
    },
    {
      $set: {
        'dispatch.dispatchingAt': new Date(now),
        'dispatch.huntAttempt': attempt,
        ...(attempt === 1 ? { 'dispatch.huntStartedAt': new Date(now) } : {}),
      },
    },
    { new: true },
  ).populate(['restaurantId', 'userId']);

  if (!order) {
    logger.info(`tryAutoAssign: Skip step ${attempt} for ${orderId} (accepted, not dispatchable, already hunting, or stale check).`);
    return null;
  }

  const huntStartedAt = order.dispatch?.huntStartedAt;
  let nextDelayMs = null;
  try {
    if (attempt > DISPATCH_STEPS.length) {
      await escalateToAdmin(order);
      return order;
    }

    const step = DISPATCH_STEPS[attempt - 1];
    const offers = order.dispatch?.offeredTo || [];
    const offeredIds = new Set(offers.map((o) => String(o.partnerId)));
    const rejectedIds = offers.filter((o) => o.action === 'rejected').map((o) => String(o.partnerId));
    const isCashOrder = String(order.payment?.method || 'cash').toLowerCase() === 'cash';

    const { partners: nearby } = await listNearbyOnlineDeliveryPartners(order.restaurantId, {
      maxKm: step.radiusKm,
      limit: 50,
      requiredAmount: isCashOrder ? Number(order?.pricing?.total || 0) : 0,
      allowOverLimitFallback: true,
      zoneId: order.zoneId || order.restaurantId?.zoneId || null,
      excludeIds: rejectedIds,
    });
    const available = await dropBusyPartners(nearby || []);
    const targets = step.batch === 'all'
      ? available
      : available.filter((p) => !offeredIds.has(String(p.partnerId))).slice(0, step.batch);

    if (targets.length === 0) {
      logger.info(`[Dispatch] Step ${attempt}/${DISPATCH_STEPS.length} for ${order._id}: no free rider within ${step.radiusKm}km.`);
      nextDelayMs = EMPTY_STEP_WAIT_MS;
      return order;
    }

    logger.info(
      `[Dispatch] Step ${attempt}/${DISPATCH_STEPS.length} for ${order._id}: offering to ${targets.length} rider(s) within ${step.radiusKm}km (nearest ${targets[0].distanceKm}km).`,
    );
    await sendOfferToPartners(order, targets);

    const newEntries = targets
      .filter((p) => !offeredIds.has(String(p.partnerId)))
      .map((p) => ({
        partnerId: p.partnerId,
        at: new Date(),
        action: 'offered',
        allowOverLimit: Boolean(p.allowOverLimit),
        requiredCashForOrder: Number(p.requiredCashForOrder || 0),
      }));
    if (newEntries.length > 0) {
      // $push only: never overwrite a rider who accepted meanwhile.
      await FoodOrder.updateOne(
        { _id: order._id },
        { $push: { 'dispatch.offeredTo': { $each: newEntries } } },
      );
    }
    nextDelayMs = step.waitMs;
    return order;
  } catch (err) {
    logger.error(`[Dispatch] Step ${attempt} for ${order._id} failed: ${err?.message || err}`);
    nextDelayMs = EMPTY_STEP_WAIT_MS;
    return order;
  } finally {
    await FoodOrder.updateOne({ _id: order._id }, { $unset: { 'dispatch.dispatchingAt': '' } });
    if (nextDelayMs != null) {
      await scheduleDispatchCheck(order._id.toString(), attempt + 1, nextDelayMs, huntStartedAt);
    }
  }
}

/** Scheduled check: nobody accepted during the last step, so run the next one. */
export async function processDispatchTimeout(orderId, _partnerId, data = {}) {
  let attempt = Number(data?.attempt) || 0;
  if (!attempt) {
    // Jobs queued before this version carry no attempt number.
    const current = await FoodOrder.findById(orderId).select('dispatch.huntAttempt').lean();
    if (!current) return;
    attempt = (Number(current.dispatch?.huntAttempt) || 0) + 1;
  }
  await tryAutoAssign(orderId, { attempt, huntStartedAt: data?.huntStartedAt || null });
}

/** Orders flagged by escalateToAdmin that still have no rider (admin polling safety net). */
export async function listOrdersNeedingManualAssign() {
  const orders = await FoodOrder.find({
    orderType: 'delivery',
    orderStatus: { $in: DISPATCHABLE_STATUSES },
    'dispatch.status': 'unassigned',
    'dispatch.manualAssignRequired': true,
  })
    .select('order_id restaurantId dispatch.adminAlertedAt dispatch.offeredTo.partnerId')
    .populate('restaurantId', 'restaurantName name')
    .sort({ 'dispatch.adminAlertedAt': -1 })
    .limit(50)
    .lean();

  return orders.map((o) => ({
    orderId: String(o._id),
    orderMongoId: String(o._id),
    orderDisplayId: o.order_id || String(o._id),
    restaurantName: o.restaurantId?.restaurantName || o.restaurantId?.name || '',
    offeredCount: new Set((o.dispatch?.offeredTo || []).map((x) => String(x.partnerId))).size,
    adminAlertedAt: o.dispatch?.adminAlertedAt || null,
  }));
}

/** Clear the hunt so tryAutoAssign can start it again from step 1. */
export function resetDispatchHunt(order) {
  if (!order?.dispatch) return;
  order.dispatch.huntAttempt = 0;
  order.dispatch.huntStartedAt = undefined;
  order.dispatch.manualAssignRequired = false;
  order.dispatch.adminAlertedAt = undefined;
  order.dispatch.dispatchingAt = undefined;
}


export async function resendDeliveryNotificationRestaurant(orderId, restaurantId) {
  const identity = buildOrderIdentityFilter(orderId);
  const order = await FoodOrder.findOne({
    ...identity,
    restaurantId: new mongoose.Types.ObjectId(restaurantId),
  });

  if (!order) throw new NotFoundError('Order not found');

  const activeStatuses = ['preparing', 'ready_for_pickup', 'ready'];
  if (!activeStatuses.includes(order.orderStatus)) {
    throw new ValidationError(`Cannot resend notification for order in status: ${order.orderStatus}`);
  }

  if (order.dispatch?.status === 'accepted') {
    throw new ValidationError('A delivery partner has already accepted this order.');
  }

  const paymentMethod = String(order.payment?.method || 'cash').toLowerCase();
  const requiredAmount = paymentMethod === 'cash' ? Number(order?.pricing?.total || 0) : 0;
  const preview = await listNearbyOnlineDeliveryPartners(order.restaurantId, {
    maxKm: DISPATCH_STEPS[DISPATCH_STEPS.length - 1].radiusKm,
    limit: 15,
    requiredAmount,
    allowOverLimitFallback: true,
  });
  const shortlistedCount = Array.isArray(preview?.partners) ? preview.partners.length : 0;

  order.dispatch.status = 'unassigned';
  order.dispatch.deliveryPartnerId = null;
  order.dispatch.offeredTo = [];
  resetDispatchHunt(order);
  await order.save();

  await tryAutoAssign(order._id);

  const refreshed = await FoodOrder.findById(order._id)
    .select('dispatch.offeredTo dispatch.status dispatch.deliveryPartnerId')
    .lean();
  const notifiedCount = Array.isArray(refreshed?.dispatch?.offeredTo)
    ? refreshed.dispatch.offeredTo.filter((entry) => entry?.action === 'offered').length
    : 0;
  const notifiedPartnerIds = Array.isArray(refreshed?.dispatch?.offeredTo)
    ? refreshed.dispatch.offeredTo
        .filter((entry) => entry?.action === 'offered' && entry?.partnerId)
        .map((entry) => String(entry.partnerId))
    : [];
  const io = getIO();
  const connectedSocketCount = io
    ? notifiedPartnerIds.reduce((count, pid) => {
        const roomName = rooms.delivery(pid);
        const roomSize = io?.sockets?.adapter?.rooms?.get(roomName)?.size || 0;
        return count + roomSize;
      }, 0)
    : 0;

  return {
    success: true,
    notifiedCount,
    shortlistedCount,
    requiredAmount,
    connectedSocketCount,
    dispatchStatus: refreshed?.dispatch?.status || 'unassigned',
  };
}
