import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import Layout from "./components/Layout";
import { useAuth } from "./context/AuthContext";
import LoginPage from "./pages/LoginPage";
import { Loading } from "./components/Feedback";

const DashboardPage = lazy(() => import("./pages/DashboardPage"));
const CameraWallPage = lazy(() => import("./pages/CameraWallPage"));
const IncidentsPage = lazy(() => import("./pages/IncidentsPage"));
const RecordsPage = lazy(() => import("./pages/RecordsPage"));
const ReportsPage = lazy(() => import("./pages/ReportsPage"));
const RoomsPage = lazy(() => import("./pages/RoomsPage"));
const RulesPage = lazy(() => import("./pages/RulesPage"));
const TenantsPage = lazy(() => import("./pages/TenantsPage"));
const SettingsPage = lazy(() => import("./pages/SettingsPage"));

function ProtectedLayout() {
  const { user } = useAuth();
  return user ? <Layout /> : <Navigate to="/login" replace />;
}

function LoginRoute() {
  const { user } = useAuth();
  return user ? <Navigate to="/" replace /> : <LoginPage />;
}

export default function App() {
  return <Suspense fallback={<Loading label="Loading page" />}><Routes>
    <Route path="/login" element={<LoginRoute />} />
    <Route element={<ProtectedLayout />}>
      <Route path="/" element={<DashboardPage />} />
      <Route path="/tenants" element={<TenantsPage />} />
      <Route path="/face-registration" element={<Navigate to="/tenants" replace />} />
      <Route path="/rooms" element={<RoomsPage />} />
      <Route path="/rules" element={<RulesPage />} />
      <Route path="/incidents" element={<IncidentsPage />} />
      <Route path="/records" element={<RecordsPage />} />
      <Route path="/monitoring" element={null} />
      <Route path="/camera-wall" element={<CameraWallPage />} />
      <Route path="/reports" element={<ReportsPage />} />
      <Route path="/settings" element={<SettingsPage />} />
    </Route>
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes></Suspense>;
}
