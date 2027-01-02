import { API_BASE_URL } from "@food/api/config";

const LOCAL_URL = /^(https?|wss?):\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i;

/**
 * Resolves the Socket.IO server URL dynamically:
 * 1. Uses VITE_SOCKET_URL from environment if provided (e.g., http://localhost:5001)
 *    (a localhost value is ignored when the site is opened on a real domain)
 * 2. Defaults to API_BASE_URL origin (e.g., http://localhost:5000)
 * 3. Relative API_BASE_URL (e.g., /api/v1) -> the site's own origin
 * 
 * @returns {string} Socket server URL
 */
export function getSocketUrl() {
  const page = typeof window !== "undefined" ? window.location : null;
  const isLocalPage = !page || ["localhost", "127.0.0.1"].includes(page.hostname);

  const customSocketUrl = import.meta.env.VITE_SOCKET_URL;
  const custom = typeof customSocketUrl === "string" ? customSocketUrl.trim() : "";
  if (custom && (isLocalPage || !LOCAL_URL.test(custom))) {
    return custom.replace(/\/+$/, "");
  }

  const backendUrl = API_BASE_URL;
  try {
    return new URL(backendUrl, page?.origin).origin;
  } catch {
    return String(backendUrl || "")
      .replace(/\/api\/v\d+\/?$/i, "")
      .replace(/\/api\/?$/i, "")
      .replace(/\/+$/, "");
  }
}
