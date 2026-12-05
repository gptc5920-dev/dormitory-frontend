import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { api, API_BASE } from "../api";
import { useAuth } from "./AuthContext";
import { pushEnabledFor } from "../pushNotifications";

const CameraAlertsContext = createContext(null);
const MAX_ALERTS = 50;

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
  const desktopAlerts = user?.desktop_alerts !== false;
  const storageKey = `dormitory_camera_alerts:${encodeURIComponent(API_BASE)}:${encodeURIComponent(userKey)}`;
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
      const options = { body: alert.detail, tag: alert.tag, data: { url: alert.incidentId ? `/incidents?incident=${alert.incidentId}` : "/monitoring" } };
      if (navigator.serviceWorker && window.isSecureContext) {
        navigator.serviceWorker.register("/notification-worker.js").then(() => navigator.serviceWorker.ready).then((registration) => registration.showNotification(alert.title, options)).catch(() => {});
      } else {
        try { new window.Notification(alert.title, options); } catch { /* In-app warnings remain available. */ }
      }
    }
  }, [saveAlerts, desktopAlerts, userKey]);

  useEffect(() => {
    let active = true;
    let timer;
    let cursor = null;
    async function poll() {
      try {
        const data = await api(`/incidents/alerts/${cursor === null ? "" : `?after=${cursor}`}`);
        if (!active) return;
        if (Number.isSafeInteger(data.cursor) && Array.isArray(data.results)) {
          cursor = data.cursor;
          for (const incident of data.results) {
            notify({ title: "Camera activity needs review", detail: `${incident.incident_type.replaceAll("_", " ")} at ${incident.source_display || "camera"}. Review ${incident.reference}.`, tag: `incident-${incident.id}`, incidentId: incident.id });
          }
        }
      } catch { /* Retry when the connection returns. */ }
      if (active) timer = setTimeout(poll, 5000);
    }
    poll();
    return () => { active = false; clearTimeout(timer); };
  }, [notify]);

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
