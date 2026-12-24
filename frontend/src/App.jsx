import React from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { ToastProvider } from "./context/ToastContext";
import AppLayout from "./components/AppLayout";

import LandingPage from "./pages/LandingPage";
import LoginPage from "./pages/LoginPage";
import RegisterPage from "./pages/RegisterPage";
import DashboardPage from "./pages/DashboardPage";
import LiveTrackingPage from "./pages/LiveTrackingPage";
import FleetPage from "./pages/FleetPage";
import ShipmentsPage from "./pages/ShipmentsPage";
import RouteOptimizationPage from "./pages/RouteOptimizationPage";
import MaintenancePage from "./pages/MaintenancePage";
import DriversPage from "./pages/DriversPage";
import AnalyticsPage from "./pages/AnalyticsPage";
import IntelligencePage from "./pages/IntelligencePage";
import ReportsPage from "./pages/ReportsPage";
import NotificationsPage from "./pages/NotificationsPage";
import UsersPage from "./pages/UsersPage";
import SettingsPage from "./pages/SettingsPage";

function ProtectedRoute({ children, roles }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8F7FC] text-lavender-800 font-bold text-sm">
        Loading FleetFlow Workspace...
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/dashboard" replace />;
  return children;
}

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />

            <Route
              element={
                <ProtectedRoute>
                  <AppLayout />
                </ProtectedRoute>
              }
            >
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/tracking" element={<LiveTrackingPage />} />
              <Route path="/fleet" element={<FleetPage />} />
              <Route path="/shipments" element={<ShipmentsPage />} />
              <Route path="/routes" element={<RouteOptimizationPage />} />
              <Route path="/maintenance" element={<MaintenancePage />} />
              <Route path="/drivers" element={<DriversPage />} />
              <Route
                path="/analytics"
                element={
                  <ProtectedRoute roles={["Administrator", "Fleet Manager", "Dispatcher"]}>
                    <AnalyticsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/intelligence"
                element={
                  <ProtectedRoute roles={["Administrator", "Fleet Manager", "Dispatcher"]}>
                    <IntelligencePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/reports"
                element={
                  <ProtectedRoute roles={["Administrator", "Fleet Manager", "Dispatcher"]}>
                    <ReportsPage />
                  </ProtectedRoute>
                }
              />
              <Route path="/notifications" element={<NotificationsPage />} />
              <Route
                path="/users"
                element={
                  <ProtectedRoute roles={["Administrator"]}>
                    <UsersPage />
                  </ProtectedRoute>
                }
              />
              <Route path="/settings" element={<SettingsPage />} />
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </ToastProvider>
    </AuthProvider>
  );
}
