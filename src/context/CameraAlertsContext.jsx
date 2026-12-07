import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, API_BASE } from "../api";
import { useAuth } from "./AuthContext";
import { pushEnabledFor } from "../pushNotifications";

const CameraAlertsContext = createContext(null);
const MAX_ALERTS = 50;

function readCursor(key) {
  try {
    const saved = localStorage.getItem(key);
    const cursor = saved === null ? null : Number(saved);
    return Number.isSafeInteger(cursor) && cursor >= 0 ? cursor : null;
  } catch { return null; }
}

async function showDesktopAlert(alert, onReview) {
  const options = { body: alert.detail, tag: alert.tag, data: { url: alert.incidentId ? `/incidents?incident=${alert.incidentId}` : "/monitoring" } };
  // Desktop browsers can display immediately. Mobile browsers require a service worker.
  try {
    const notification = new window.Notification(alert.title, options);
    notification.onclick = () => { window.focus(); onReview(options.data.url); notification.close(); };
    return;
  } catch { /* Try the mobile notification API. */ }
  try {
    if (!navigator.serviceWorker || !window.isSecureContext) return;
    await navigator.serviceWorker.register("/notification-worker.js");
    const registration = await navigator.serviceWorker.ready;
    await registration.showNotification(alert.title, options);
  } catch { /* The alert remains available in the notification history. */ }
}

function readAlerts(key) {
  try {
    const saved = JSON.parse(localStorage.getItem(key) || "[]");
    if (!Array.isArray(saved)) return [];
    return saved.filter((item) => item && typeof item.id === "string" && typeof item.title === "string"
      && typeof item.detail === "string" && typeof item.read === "boolean"
      && Number.isFinite(Date.parse(item.createdAt))).slice(0, MAX_ALERTS);
  } catch { return []; }
}

export function CameraAlertsProvider({ userKey, children }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const desktopAlerts = user?.desktop_alerts !== false;
  const storageKey = `dormitory_camera_alerts:${encodeURIComponent(API_BASE)}:${encodeURIComponent(userKey)}`;
  const cursorKey = `dormitory_camera_alert_cursor:${encodeURIComponent(API_BASE)}:${encodeURIComponent(userKey)}`;
  const [alerts, setAlerts] = useState(() => readAlerts(storageKey));
  const alertsRef = useRef(alerts);

  const saveAlerts = useCallback((next) => {
    alertsRef.current = next;
    setAlerts(next);
    try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* Keep alerts available in memory. */ }
  }, [storageKey]);

  const notify = useCallback((alert) => {
    const now = Date.now();
    // Keep the cooldown across page changes and reloads as well as live scans.
    if (alertsRef.current.some((item) => (alert.incidentId && item.incidentId === alert.incidentId) || (item.tag === alert.tag && now - Date.parse(item.createdAt) < 60_000))) return;
    const entry = { ...alert, id: crypto.randomUUID(), createdAt: new Date(now).toISOString(), read: false };
    saveAlerts([entry, ...alertsRef.current].slice(0, MAX_ALERTS));
    if (desktopAlerts && window.Notification?.permission === "granted" && !(alert.incidentId && pushEnabledFor(userKey))) {
      void showDesktopAlert(alert, navigate);
    }
  }, [saveAlerts, desktopAlerts, userKey, navigate]);

  const notifyRef = useRef(notify);
  useEffect(() => { notifyRef.current = notify; }, [notify]);

  useEffect(() => {
    let active = true;
    let timer;
    let polling = false;
    const controller = new AbortController();
    let cursor = readCursor(cursorKey);
    async function poll() {
      if (!active || polling) return;
      clearTimeout(timer);
      polling = true;
      let delay = document.visibilityState === "hidden" ? 5000 : 2000;
      try {
        const data = await api(`/incidents/alerts/${cursor === null ? "" : `?after=${cursor}`}`, { timeout: 15000, signal: controller.signal });
        if (!active) return;
        if (Number.isSafeInteger(data.cursor) && data.cursor >= 0 && Array.isArray(data.results)) {
          for (const incident of data.results) {
            notifyRef.current({ title: "Camera activity needs review", detail: `${incident.incident_type.replaceAll("_", " ")} at ${incident.source_display || "camera"}. Review ${incident.reference}.`, tag: `incident-${incident.id}`, incidentId: incident.id });
          }
          const previous = cursor;
          cursor = data.cursor;
          try { localStorage.setItem(cursorKey, String(cursor)); } catch { /* Keep the cursor for this session. */ }
          if (data.results.length >= 100 && cursor !== previous) delay = 0;
        }
      } catch { /* Retry when the connection returns. */ }
      finally {
        polling = false;
        if (active) timer = setTimeout(poll, delay);
      }
    }
    const refreshWhenVisible = () => { if (document.visibilityState !== "hidden") poll(); };
    window.addEventListener("online", poll);
    window.addEventListener("focus", poll);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    poll();
    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
      window.removeEventListener("online", poll);
      window.removeEventListener("focus", poll);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  }, [cursorKey]);

  const markRead = useCallback((id) => {
    saveAlerts(alertsRef.current.map((item) => item.id === id ? { ...item, read: true } : item));
  }, [saveAlerts]);
  const markAllRead = useCallback(() => {
    saveAlerts(alertsRef.current.map((item) => ({ ...item, read: true })));
  }, [saveAlerts]);

  const value = useMemo(() => ({ alerts, notify, markRead, markAllRead }), [alerts, notify, markRead, markAllRead]);
  return <CameraAlertsContext.Provider value={value}>{children}</CameraAlertsContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useCameraAlerts() {
  return useContext(CameraAlertsContext);
}
