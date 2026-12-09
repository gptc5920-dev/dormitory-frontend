import { lazy, Suspense, useEffect, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { BellRing, Building2, Camera, ClipboardList, FileBarChart, Gauge, LogOut, Menu, MonitorPlay, ScrollText, Settings, Users, X } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { CameraAlertsProvider } from "../context/CameraAlertsContext";
import CameraNotifications, { CameraAlertToasts } from "./CameraNotifications";
import { ActiveCamerasProvider } from "../context/ActiveCamerasContext";
import { DetectionStatusProvider } from "../context/DetectionStatusContext";
import { Loading } from "./Feedback";

const MonitoringPage = lazy(() => import("../pages/MonitoringPage"));

const links = [
  ["/", "Dashboard", Gauge], ["/tenants", "Occupants", Users],
  ["/rooms", "Rooms", Building2], ["/rules", "Dormitory rules", ScrollText],
  ["/incidents", "Incidents", ClipboardList], ["/records", "Warnings & violations", BellRing],
  ["/monitoring", "Monitoring", Camera], ["/camera-wall", "Camera Wall", MonitorPlay], ["/reports", "Reports", FileBarChart],
  ["/settings", "Settings", Settings],
];

function Navigation({ onNavigate }) {
  const { user, logout } = useAuth();
  return <>
    <div className="brand"><span className="brand-mark"><Building2 size={22} /></span><span>Smart Dormitory</span></div>
    <nav aria-label="Main navigation">{links.map(([to, label, Icon]) =>
      <NavLink key={to} to={to} end={to === "/"} onClick={onNavigate}><Icon size={18} /><span>{label}</span></NavLink>
    )}</nav>
    <div className="sidebar-user">
      <div className="avatar">{(user?.first_name || user?.username || "M")[0].toUpperCase()}</div>
      <div><strong>{user?.first_name || user?.username}</strong><span>{user?.role}</span></div>
      <button className="icon-button inverse" onClick={() => logout().catch(() => {})} title="Log out" aria-label="Log out"><LogOut size={18} /></button>
    </div>
  </>;
}

export default function Layout() {
  const { user } = useAuth();
  const userKey = String(user.id ?? user.username);
  return <CameraAlertsProvider key={userKey} userKey={userKey}><ActiveCamerasProvider><DetectionStatusProvider><WorkspaceLayout /></DetectionStatusProvider></ActiveCamerasProvider></CameraAlertsProvider>;
}

function WorkspaceLayout() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const [monitoringOpened, setMonitoringOpened] = useState(pathname === "/monitoring");
  useEffect(() => { if (pathname === "/monitoring") setMonitoringOpened(true); }, [pathname]);
  const currentPage = links.find(([path]) => path === pathname)?.[1] || "Dashboard";
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 821px)");
    const closeOnDesktop = () => { if (desktop.matches) setOpen(false); };
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);
  return <div className="app-shell">
    <a className="skip-link" href="#workspace">Skip to content</a>
    <aside className="sidebar desktop-sidebar"><Navigation /></aside>
    <div className="main-content">
      <header className="workspace-bar">
        <Dialog.Root open={open} onOpenChange={setOpen}>
          <Dialog.Trigger asChild><button className="mobile-menu icon-button" aria-label="Open navigation"><Menu size={21} /></button></Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Overlay className="sidebar-scrim" />
            <Dialog.Content className="sidebar mobile-sidebar" aria-describedby={undefined}>
              <Dialog.Title className="sr-only">Workspace navigation</Dialog.Title>
              <Dialog.Close asChild><button className="sidebar-close" aria-label="Close navigation"><X size={20} /></button></Dialog.Close>
              <Navigation onNavigate={() => setOpen(false)} />
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
        <div className="breadcrumb"><span>Workspace</span><span aria-hidden="true">/</span><h1>{currentPage}</h1></div>
        <CameraNotifications />
      </header>
      <CameraAlertToasts />
      <main id="workspace" tabIndex={-1}><div hidden={pathname !== "/monitoring"}>{(monitoringOpened || pathname === "/monitoring") && <Suspense fallback={<Loading label="Loading cameras" />}><MonitoringPage /></Suspense>}</div><Outlet /></main>
    </div>
  </div>;
}
