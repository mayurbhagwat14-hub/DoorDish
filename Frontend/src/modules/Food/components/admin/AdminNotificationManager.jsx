import { useEffect, useRef } from "react"
import { useNavigate } from "react-router-dom"
import io from "socket.io-client"
import { toast } from "sonner"
import { adminAPI } from "@food/api"
import { getSocketUrl } from "@food/utils/socketConfig"
import { adminOrderAlert } from "@food/utils/adminOrderAlert"
import {
  getModuleToken,
  isTokenExpired,
  refreshModuleAccessToken,
  clearModuleAuth,
} from "@food/utils/auth"

const ORDERS_LINK = "/admin/food/orders/all"
// Poll even when the socket is connected: in production (pm2 with
// SOCKET_SEPARATE_SERVER=true) the API process may not be able to emit socket
// events, so polling guarantees the admin still hears every new order.
const POLL_MS = 15000
const MAX_REMEMBERED_ORDERS = 500

const isPendingStatus = (status) => {
  const s = String(status || "").toLowerCase()
  return !s || s === "created" || s === "pending"
}

async function getFreshAdminToken() {
  const token = getModuleToken("admin")
  if (token && !isTokenExpired(token)) return token
  return (await refreshModuleAccessToken("admin")) || null
}

/**
 * Global admin new-order listener. Mounted once in AdminLayout, so it works on
 * every admin page (not only the Orders page):
 *  - authenticated socket.io connection to the `admin_orders` room
 *  - rings (loops) + toast + browser notification on `admin_new_order`
 *  - stops ringing when the order is accepted/rejected/cancelled, or the admin
 *    clicks "View Order" / "Stop"
 *  - polling every 15s as a safety net (works even if socket events never arrive)
 *  - logs the admin out only when the refresh token is really rejected
 *
 * Other admin pages can react via window events:
 *  `adminNewOrderReceived`, `adminOrderStatusChanged`, `adminDispatchUpdated`.
 * Dispatch `adminStopOrderAlert` on window to stop the ring.
 */
export default function AdminNotificationManager() {
  const navigate = useNavigate()
  const navigateRef = useRef(navigate)
  navigateRef.current = navigate

  const socketRef = useRef(null)
  // Every order we already alerted for (socket, push or poll) - each order rings once.
  const alertedIdsRef = useRef(new Set())
  const seenPollIdsRef = useRef(null)
  // Orders we already alerted for as "no rider accepted - assign manually".
  const manualAlertedIdsRef = useRef(new Set())

  // Ask for browser-notification permission on the first click.
  useEffect(() => {
    if (typeof Notification === "undefined" || Notification.permission !== "default") return undefined
    const ask = () => {
      Notification.requestPermission().catch(() => {})
      window.removeEventListener("click", ask)
    }
    window.addEventListener("click", ask)
    return () => window.removeEventListener("click", ask)
  }, [])

  // Session expired for real (refresh token rejected) -> go to login.
  useEffect(() => {
    const onRefreshFailed = (e) => {
      if (e?.detail?.module !== "admin") return
      adminOrderAlert.stop()
      clearModuleAuth("admin")
      navigateRef.current("/admin/login", { replace: true })
    }
    window.addEventListener("authRefreshFailed", onRefreshFailed)
    return () => window.removeEventListener("authRefreshFailed", onRefreshFailed)
  }, [])

  // Allow any page to stop the ring.
  useEffect(() => {
    const onStop = (e) => adminOrderAlert.stop(e?.detail?.orderId)
    window.addEventListener("adminStopOrderAlert", onStop)
    return () => window.removeEventListener("adminStopOrderAlert", onStop)
  }, [])

  useEffect(() => {
    let disposed = false
    let pollTimer = null

    const alertNewOrder = (payload = {}) => {
      const orderId = String(payload.orderId || payload.orderMongoId || payload.order?._id || "")
      const key = orderId || `unknown-${Date.now()}`
      if (orderId) {
        if (alertedIdsRef.current.has(orderId)) return
        alertedIdsRef.current.add(orderId)
        if (alertedIdsRef.current.size > MAX_REMEMBERED_ORDERS) {
          const oldest = alertedIdsRef.current.values().next().value
          alertedIdsRef.current.delete(oldest)
        }
      }

      const displayId = payload.orderDisplayId || payload.order?.order_id || orderId
      const restaurantName = payload.restaurantName || ""
      const total = payload.totalAmount ?? payload.order?.pricing?.total
      const title = "🔔 New Order Received!"
      const description = [
        displayId ? `Order #${displayId}` : "A new order arrived",
        restaurantName,
        total != null && total !== "" ? `₹${total}` : "",
      ]
        .filter(Boolean)
        .join(" • ")

      const link = orderId ? `${ORDERS_LINK}?orderId=${encodeURIComponent(orderId)}` : ORDERS_LINK

      adminOrderAlert.start({ id: key })

      toast(title, {
        id: `admin-order-${key}`,
        description,
        // Stays (and keeps ringing) until the admin clicks View Order / Stop.
        duration: Infinity,
        dismissible: false,
        action: {
          label: "View Order",
          onClick: () => {
            adminOrderAlert.stop()
            navigateRef.current(link)
          },
        },
        cancel: {
          label: "Stop",
          onClick: () => adminOrderAlert.stop(),
        },
        onDismiss: () => adminOrderAlert.stop(key),
      })

      adminOrderAlert.notify(title, description, { tag: `admin-order-${key}`, targetUrl: link })

      window.dispatchEvent(new CustomEvent("adminNewOrderReceived", { detail: payload }))
    }

    const onStatusUpdate = (payload = {}) => {
      const status = payload.orderStatus || payload.status
      // Ring key is the Mongo _id; prefer orderMongoId (orderId may be the display id).
      const orderId = String(payload.orderMongoId || payload.orderId || "")
      if (!isPendingStatus(status)) {
        // The order was accepted / rejected / cancelled - stop its ring.
        if (orderId) adminOrderAlert.stop(orderId)
        toast.dismiss(`admin-order-${orderId}`)
      }
      window.dispatchEvent(new CustomEvent("adminOrderStatusChanged", { detail: payload }))
    }

    // Auto-dispatch gave up: no nearby delivery partner accepted. Ring until the
    // admin opens the order (or a rider gets assigned) so they assign one manually.
    const alertManualAssign = (payload = {}) => {
      const orderId = String(payload.orderMongoId || payload.orderId || "")
      if (!orderId || manualAlertedIdsRef.current.has(orderId)) return
      manualAlertedIdsRef.current.add(orderId)
      if (manualAlertedIdsRef.current.size > MAX_REMEMBERED_ORDERS) {
        const oldest = manualAlertedIdsRef.current.values().next().value
        manualAlertedIdsRef.current.delete(oldest)
      }

      const key = `manual-${orderId}`
      const displayId = payload.orderDisplayId || orderId
      const title = "⚠️ No delivery partner accepted"
      const description = [
        `Order #${displayId}`,
        payload.restaurantName || "",
        payload.offeredCount ? `offered to ${payload.offeredCount} rider(s)` : "no rider nearby",
        "assign manually",
      ]
        .filter(Boolean)
        .join(" • ")
      const link = `${ORDERS_LINK}?orderId=${encodeURIComponent(orderId)}`

      adminOrderAlert.start({ id: key })
      toast.warning(title, {
        id: `admin-order-${key}`,
        description,
        duration: Infinity,
        dismissible: false,
        action: {
          label: "Assign Rider",
          onClick: () => {
            adminOrderAlert.stop()
            navigateRef.current(link)
          },
        },
        cancel: {
          label: "Stop",
          onClick: () => adminOrderAlert.stop(),
        },
        onDismiss: () => adminOrderAlert.stop(key),
      })
      adminOrderAlert.notify(title, description, { tag: `admin-order-${key}`, targetUrl: link })
      window.dispatchEvent(new CustomEvent("adminDispatchNeedsManual", { detail: payload }))
    }

    const onDispatchUpdated = (payload = {}) => {
      const status = String(payload.status || "").toLowerCase()
      const orderId = String(payload.orderMongoId || payload.orderId || "")
      if (orderId && (status === "assigned" || status === "accepted")) {
        // A rider got the order: the "assign manually" alert is no longer needed.
        adminOrderAlert.stop(`manual-${orderId}`)
        toast.dismiss(`admin-order-manual-${orderId}`)
      }
      window.dispatchEvent(new CustomEvent("adminDispatchUpdated", { detail: payload }))
    }

    // Safety net for the manual-assign alert (socket events may not reach the admin).
    const pollManualAssign = async () => {
      if (disposed) return
      try {
        const res = await adminAPI.getOrdersNeedingManualAssign()
        const list = res?.data?.data?.orders ?? res?.data?.orders ?? []
        if (Array.isArray(list)) list.forEach((o) => alertManualAssign(o))
      } catch {
        /* ignore - older backend or network error */
      }
    }

    // Safety net: poll the latest orders and ring for new pending ones (runs even
    // when the socket is connected; already-alerted orders are skipped).
    const pollOnce = async () => {
      if (disposed) return
      try {
        const res = await adminAPI.getOrders({ page: 1, limit: 10 })
        const payload = res?.data?.data || res?.data || {}
        const list = payload?.orders ?? payload?.docs ?? payload?.data ?? (Array.isArray(payload) ? payload : [])
        const orders = Array.isArray(list) ? list : []
        const ids = new Set(orders.map((o) => String(o._id || o.id || "")).filter(Boolean))
        if (seenPollIdsRef.current) {
          orders
            .filter((o) => !seenPollIdsRef.current.has(String(o._id || o.id || "")))
            .filter((o) => isPendingStatus(o.orderStatus || o.status))
            .forEach((o) =>
              alertNewOrder({
                orderId: String(o._id || o.id),
                orderDisplayId: o.order_id || o.orderId,
                restaurantName: o.restaurantName || o.restaurantId?.restaurantName || "",
                totalAmount: o.pricing?.total,
              }),
            )
        }
        seenPollIdsRef.current = ids
      } catch {
        /* ignore - axios interceptor handles 401 refresh */
      }
    }

    const connect = async () => {
      const token = await getFreshAdminToken()
      if (disposed || !token) return

      const socket = io(getSocketUrl(), {
        transports: ["websocket", "polling"],
        reconnection: true,
        reconnectionAttempts: Infinity,
        reconnectionDelay: 1000,
        reconnectionDelayMax: 5000,
        timeout: 20000,
        auth: { token },
      })
      socketRef.current = socket

      socket.on("connect", () => {
        socket.emit("join-admin-orders")
      })

      socket.on("connect_error", async (err) => {
        const msg = String(err?.message || "")
        if (msg !== "AUTH_INVALID" && msg !== "AUTH_MISSING") return
        // Access token expired/invalid: refresh silently and reconnect.
        const fresh = await refreshModuleAccessToken("admin")
        if (disposed || !fresh) return
        socket.auth = { token: fresh }
        socket.connect()
      })

      socket.on("admin_new_order", alertNewOrder)
      socket.on("admin_order_status_update", onStatusUpdate)
      socket.on("order_status_update", onStatusUpdate)
      socket.on("admin_dispatch_updated", onDispatchUpdated)
      socket.on("admin_dispatch_needs_manual", alertManualAssign)
    }

    // When the access token gets refreshed elsewhere (axios), use it for the socket too.
    const onAuthRefreshed = (e) => {
      if (e?.detail?.module !== "admin" || !socketRef.current) return
      socketRef.current.auth = { token: e.detail.token }
      if (!socketRef.current.connected) socketRef.current.connect()
    }
    window.addEventListener("authRefreshed", onAuthRefreshed)

    // FCM foreground push for a new order (firebaseMessaging forwards it here
    // instead of playing its own sound). De-duplicated with the socket event.
    const onPushNewOrder = (e) => {
      const d = e?.detail || {}
      alertNewOrder({ orderId: d.orderId })
    }
    window.addEventListener("adminPushNewOrder", onPushNewOrder)

    const onPushDispatchManual = (e) => {
      const d = e?.detail || {}
      alertManualAssign({ orderId: d.orderId })
    }
    window.addEventListener("adminPushDispatchManual", onPushDispatchManual)

    connect()
    pollOnce() // first run only records existing orders (baseline), no ring
    pollManualAssign() // orders still waiting for a rider do ring on load
    pollTimer = setInterval(() => {
      pollOnce()
      pollManualAssign()
    }, POLL_MS)

    return () => {
      disposed = true
      clearInterval(pollTimer)
      window.removeEventListener("authRefreshed", onAuthRefreshed)
      window.removeEventListener("adminPushNewOrder", onPushNewOrder)
      window.removeEventListener("adminPushDispatchManual", onPushDispatchManual)
      adminOrderAlert.stop()
      if (socketRef.current) {
        socketRef.current.removeAllListeners()
        socketRef.current.disconnect()
        socketRef.current = null
      }
    }
  }, [])

  // No UI: ringing + toast only. (Sound starts on the first click if the
  // browser blocked autoplay - see adminOrderAlert.js.)
  return null
}
