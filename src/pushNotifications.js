import { api } from "./api";

const STORAGE_KEY = "dormitory_push_enabled";
export function pushEnabledFor(userKey) {
  try { return localStorage.getItem(STORAGE_KEY) === String(userKey); } catch { return false; }
}

function setEnabled(userKey) {
  try { if (userKey == null) localStorage.removeItem(STORAGE_KEY); else localStorage.setItem(STORAGE_KEY, String(userKey)); } catch { /* Push is still registered with the server. */ }
}

function decodeKey(key) {
  const padded = (key + "=".repeat((4 - key.length % 4) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(padded), (char) => char.charCodeAt(0));
}

export async function enableDevicePush(userKey) {
  if (!window.isSecureContext || !("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    throw new Error("Push notifications are unavailable here. Use HTTPS and a supported browser; on iPhone, add this site to the Home Screen first.");
  }
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error("Notification permission was not granted on this device.");
  const config = await api("/push/config/");
  if (!config.enabled || !config.public_key) throw new Error("Push notifications are not configured on the server.");
  await navigator.serviceWorker.register("/notification-worker.js");
  const registration = await navigator.serviceWorker.ready;
  let subscription = await registration.pushManager.getSubscription();
  const wantedKey = decodeKey(config.public_key);
  if (subscription?.options?.applicationServerKey) {
    const actual = new Uint8Array(subscription.options.applicationServerKey);
    if (actual.length !== wantedKey.length || actual.some((value, index) => value !== wantedKey[index])) {
      await subscription.unsubscribe();
      subscription = null;
    }
  }
  subscription ||= await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: wantedKey });
  await api("/push/subscription/", { method: "POST", body: JSON.stringify(subscription.toJSON()) });
  setEnabled(userKey);
}

export async function disableDevicePush() {
  if (!("serviceWorker" in navigator)) { setEnabled(null); return; }
  const registration = await navigator.serviceWorker.getRegistration("/");
  const subscription = await registration?.pushManager?.getSubscription();
  if (subscription) {
    await api("/push/subscription/", { method: "DELETE", body: JSON.stringify({ endpoint: subscription.endpoint }) });
    await subscription.unsubscribe();
  }
  setEnabled(null);
}
