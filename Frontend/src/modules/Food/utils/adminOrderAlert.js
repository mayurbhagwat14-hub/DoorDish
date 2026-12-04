/**
 * Admin new-order alert (shared singleton).
 *
 * One ringing player for the whole admin panel, so the global socket listener
 * (AdminNotificationManager) and OrdersPage never ring on top of each other.
 *
 * - Plays the admin ringtone (`admin_order_alert.mp3`, taken from silaiwala)
 *   in a continuous loop until stopped or until the max duration.
 * - Falls back to WebAudio beeps if the mp3 can't be played.
 * - Unlocks audio on the first click/key/touch (browser autoplay rule). If a ring
 *   was blocked before that, it starts as soon as the admin interacts.
 */

// Admin new-order ringtone (same ringtone as the silaiwala project).
// Played with `loop = true`, so it rings continuously until stopped.
const ADMIN_RINGTONE = "/assets/media/admin_order_alert.mp3";

// Only used to re-try playback if the browser paused/blocked the looping audio.
const LOOP_INTERVAL_MS = 4500;
// 0 = ring until the admin clicks View Order / Stop (or the order is accepted/rejected).
const DEFAULT_MAX_DURATION_MS = 0;

const isBrowser = typeof window !== "undefined" && typeof document !== "undefined";

class AdminOrderAlert {
  constructor() {
    this.audio = null;
    this.audioCtx = null;
    this.loopTimer = null;
    this.safetyTimer = null;
    this.isPlaying = false;
    this.activeId = null;
    this.unlocked = false;
    this.blocked = false;
    this.listeners = new Set();

    if (isBrowser) this._installUnlockListeners();
  }

  /** Subscribe to state changes ({ isPlaying, activeId, blocked }). Returns unsubscribe. */
  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  _emit() {
    const state = { isPlaying: this.isPlaying, activeId: this.activeId, blocked: this.blocked };
    this.listeners.forEach((fn) => {
      try {
        fn(state);
      } catch {
        /* ignore */
      }
    });
  }

  _ensureAudio() {
    if (!this.audio) {
      this.audio = new Audio(ADMIN_RINGTONE);
      this.audio.preload = "auto";
      this.audio.volume = 1;
    }
    return this.audio;
  }

  _installUnlockListeners() {
    // NOTE: a *muted* play() always succeeds (even without a real click), so it
    // can't be used to decide "sound is unlocked". Instead, on every real user
    // gesture: if a ring is active but not audible, start it right here inside
    // the gesture (browsers allow unmuted play only from a gesture).
    const onGesture = () => {
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx && !this.audioCtx) this.audioCtx = new AudioCtx();
        if (this.audioCtx?.state === "suspended") this.audioCtx.resume().catch(() => {});
      } catch {
        /* ignore */
      }

      if (this.isPlaying && (this.blocked || !this.audio || this.audio.paused)) {
        this.enableSound();
      }
    };

    ["pointerdown", "click", "keydown", "touchstart"].forEach((evt) => {
      window.addEventListener(evt, onGesture, { capture: true, passive: true });
    });
  }

  /**
   * Call directly from a click handler: starts the ringtone synchronously
   * inside the user gesture so the browser allows sound.
   */
  enableSound() {
    try {
      const audio = this._ensureAudio();
      audio.loop = true;
      audio.muted = false;
      audio.volume = 1;
      const p = audio.play(); // must be called synchronously within the gesture
      const onOk = () => {
        this.unlocked = true;
        if (this.blocked) {
          this.blocked = false;
          this._emit();
        }
        // If no order is ringing (admin just enabled sound), don't keep playing.
        if (!this.isPlaying) {
          audio.pause();
          audio.currentTime = 0;
        }
      };
      if (p && typeof p.then === "function") {
        p.then(onOk).catch((err) => {
          console.warn("[AdminOrderAlert] enableSound failed:", err?.name, err?.message);
        });
      } else {
        onOk();
      }
    } catch (err) {
      console.warn("[AdminOrderAlert] enableSound error:", err?.name, err?.message);
    }
  }

  _beep() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;
    try {
      if (!this.audioCtx) this.audioCtx = new AudioCtx();
      const ctx = this.audioCtx;
      if (ctx.state !== "running") return false;
      const tone = (startAt, frequency, duration) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = frequency;
        gain.gain.value = 0.0001;
        osc.connect(gain);
        gain.connect(ctx.destination);
        const start = ctx.currentTime + startAt;
        osc.start(start);
        gain.gain.exponentialRampToValueAtTime(0.25, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
        osc.stop(start + duration + 0.02);
      };
      tone(0, 880, 0.2);
      tone(0.26, 880, 0.2);
      tone(0.52, 988, 0.26);
      return true;
    } catch {
      return false;
    }
  }

  async _playOnce() {
    try {
      const audio = this._ensureAudio();
      audio.loop = true; // ring continuously (silaiwala style) until stop()
      audio.muted = false;
      audio.volume = 1;
      audio.currentTime = 0;
      await audio.play();
      if (this.blocked) {
        this.blocked = false;
        this._emit();
      }
      try {
        if (navigator.vibrate) navigator.vibrate([200, 100, 200, 100, 300]);
      } catch {
        /* ignore */
      }
      return true;
    } catch (err) {
      console.warn("[AdminOrderAlert] ringtone play failed:", err?.name, err?.message);
      if (this._beep()) return true;
      if (err?.name === "NotAllowedError" && !this.blocked) {
        this.blocked = true;
        this._emit();
      }
      return false;
    }
  }

  /**
   * Start ringing for an order. Rings again every few seconds until `stop()`
   * is called (or `maxDurationMs` passes, if > 0). Calling again while ringing for the
   * same order does nothing; a different order restarts the loop.
   */
  start({ id = "new-order", maxDurationMs = DEFAULT_MAX_DURATION_MS } = {}) {
    if (!isBrowser) return;
    if (this.isPlaying && this.activeId === id) return;

    this._clearTimers();
    this.isPlaying = true;
    this.activeId = id;
    this._emit();

    this._playOnce();
    // The ringtone loops by itself; this only re-tries if playback got
    // blocked/paused (it does NOT restart a ringtone that is already playing).
    this.loopTimer = setInterval(() => {
      if (!this.isPlaying) return this.stop();
      if (this.audio && !this.audio.paused) return;
      this._playOnce();
    }, LOOP_INTERVAL_MS);
    if (Number(maxDurationMs) > 0) {
      this.safetyTimer = setTimeout(() => this.stop(), Math.max(10000, Number(maxDurationMs)));
    }
  }

  /** Stop ringing. If `id` is given, only stops when that order is the one ringing. */
  stop(id) {
    if (id && this.activeId && this.activeId !== id) return;
    this._clearTimers();
    if (this.audio) {
      try {
        this.audio.pause();
        this.audio.currentTime = 0;
      } catch {
        /* ignore */
      }
    }
    const changed = this.isPlaying;
    this.isPlaying = false;
    this.activeId = null;
    if (changed) this._emit();
  }

  _clearTimers() {
    if (this.loopTimer) clearInterval(this.loopTimer);
    if (this.safetyTimer) clearTimeout(this.safetyTimer);
    this.loopTimer = null;
    this.safetyTimer = null;
  }

  /** Show an OS/browser notification (works when the tab is in the background). */
  async notify(title, body, { tag, targetUrl = "/admin/food/orders/all" } = {}) {
    if (!isBrowser || typeof Notification === "undefined") return;
    if (Notification.permission !== "granted") return;
    const options = {
      body,
      tag: tag || undefined,
      renotify: true,
      requireInteraction: true,
      silent: false,
      vibrate: [200, 100, 200, 100, 300],
      icon: "/favicon.ico",
      data: { targetUrl, link: targetUrl },
    };
    try {
      if ("serviceWorker" in navigator) {
        const registration = await navigator.serviceWorker.getRegistration();
        if (registration) {
          await registration.showNotification(title, options);
          return;
        }
      }
      const n = new Notification(title, options);
      n.onclick = () => {
        window.focus();
        window.location.assign(targetUrl);
        n.close();
      };
    } catch {
      /* ignore */
    }
  }
}

export const adminOrderAlert = new AdminOrderAlert();
export default adminOrderAlert;
