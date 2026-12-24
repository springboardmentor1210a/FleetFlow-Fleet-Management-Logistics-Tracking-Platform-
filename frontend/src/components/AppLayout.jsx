import React, { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  BarChart3,
  Bell,
  BrainCircuit,
  ChevronDown,
  FileSpreadsheet,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Moon,
  Navigation,
  Package,
  Search,
  Settings,
  Shield,
  Sun,
  Truck,
  User,
  Users,
  Wrench,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import apiClient from "../api/client";
import { FleetFlowLogo, SidebarRoadCard } from "./Illustrations3D";
import VoiceAssistant from "./VoiceAssistant";

export default function AppLayout() {
  const { user, logout } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [recentNotifs, setRecentNotifs] = useState([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [contrastMode, setContrastMode] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const searchRef = useRef(null);

  const fetchNotifications = async () => {
    try {
      const res = await apiClient.get("/notifications?limit=5");
      setUnreadCount(res.data.unread_count || 0);
      setRecentNotifs(res.data.items || []);
    } catch {
      // silent
    }
  };

  useEffect(() => {
    fetchNotifications();
    const timer = setInterval(fetchNotifications, 25000);
    return () => clearInterval(timer);
  }, []);

  // Global quick search across vehicles, shipments & routes
  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      return;
    }
    const t = setTimeout(async () => {
      try {
        const [vRes, sRes] = await Promise.all([
          apiClient.get(`/fleet/vehicles?search=${encodeURIComponent(searchQuery)}&page_size=3`),
          apiClient.get(`/shipments?search=${encodeURIComponent(searchQuery)}&page_size=3`),
        ]);
        const hits = [
          ...vRes.data.items.map((v) => ({
            type: "Vehicle",
            label: `${v.vehicle_code} (${v.registration_number})`,
            sub: `${v.current_city} • ${v.current_status}`,
            to: "/fleet",
          })),
          ...sRes.data.items.map((s) => ({
            type: "Shipment",
            label: `${s.tracking_number} • ${s.pickup_city} → ${s.delivery_city}`,
            sub: `${s.customer_name} • ${s.status}`,
            to: "/shipments",
          })),
        ];
        setSearchResults(hits);
        setSearchOpen(true);
      } catch {
        setSearchResults([]);
      }
    }, 240);
    return () => clearTimeout(t);
  }, [searchQuery]);

  // Primary Sidebar Items matching Reference Image 2 + complete module access
  const primaryNav = [
    { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard, roles: ["Administrator", "Fleet Manager", "Dispatcher", "Driver"] },
    { to: "/fleet", label: "Fleet", icon: Truck, roles: ["Administrator", "Fleet Manager", "Dispatcher", "Driver"] },
    { to: "/shipments", label: "Shipments", icon: Package, roles: ["Administrator", "Fleet Manager", "Dispatcher", "Driver"] },
    { to: "/tracking", label: "Live Tracking", icon: MapPin, roles: ["Administrator", "Fleet Manager", "Dispatcher", "Driver"] },
    { to: "/analytics", label: "Analytics", icon: BarChart3, roles: ["Administrator", "Fleet Manager", "Dispatcher"] },
    { to: "/reports", label: "Reports", icon: FileSpreadsheet, roles: ["Administrator", "Fleet Manager", "Dispatcher"] },
    { to: "/settings", label: "Settings", icon: Settings, roles: ["Administrator", "Fleet Manager", "Dispatcher", "Driver"] },
    { to: "/notifications", label: "Notifications", icon: Bell, roles: ["Administrator", "Fleet Manager", "Dispatcher", "Driver"] },
  ].filter((item) => item.roles.includes(user?.role));

  const operationsNav = [
    { to: "/routes", label: "Route Optimizer", icon: Navigation, roles: ["Administrator", "Fleet Manager", "Dispatcher", "Driver"] },
    { to: "/maintenance", label: "Maintenance", icon: Wrench, roles: ["Administrator", "Fleet Manager", "Dispatcher", "Driver"] },
    { to: "/drivers", label: "Drivers", icon: Users, roles: ["Administrator", "Fleet Manager", "Dispatcher", "Driver"] },
    { to: "/intelligence", label: "AI Insights", icon: BrainCircuit, roles: ["Administrator", "Fleet Manager", "Dispatcher"] },
    { to: "/users", label: "User & RBAC", icon: Shield, roles: ["Administrator"] },
  ].filter((item) => item.roles.includes(user?.role));

  const handleLogout = async () => {
    await logout();
    addToast("Signed out of FleetFlow.", "info");
    navigate("/login");
  };

  const renderNavLink = (item) => {
    const Icon = item.icon;
    return (
      <NavLink
        key={item.to}
        to={item.to}
        onClick={() => setMobileOpen(false)}
        className={({ isActive }) =>
          `group relative flex items-center justify-between px-3.5 py-2.5 rounded-2xl text-[13px] font-semibold transition-all ${
            isActive
              ? "bg-gradient-to-r from-[#E9DCFF] to-[#D5BCFF]/80 text-[#251044] shadow-[0_6px_18px_-8px_rgba(133,71,232,0.45)]"
              : "text-[#5A467A] hover:bg-[#F5F0FF] hover:text-[#5424A8]"
          }`
        }
      >
        {({ isActive }) => (
          <>
            {isActive && (
              <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-[#8547E8]" />
            )}
            <span className="flex items-center gap-3 pl-1">
              <Icon className={`w-4 h-4 shrink-0 ${isActive ? "text-[#5424A8]" : "text-[#8470A6] group-hover:text-[#8547E8]"}`} />
              {item.label}
            </span>
            {item.to === "/notifications" && unreadCount > 0 && (
              <span className="px-1.5 py-0.5 min-w-[20px] text-center text-[10px] font-bold rounded-full bg-rose-500 text-white">
                {unreadCount}
              </span>
            )}
          </>
        )}
      </NavLink>
    );
  };

  const SidebarContent = () => (
    <div className="flex flex-col h-full py-5 px-3.5">
      <Link to="/" className="px-2 mb-5 block">
        <FleetFlowLogo />
      </Link>

      <div className="flex-1 overflow-y-auto pr-0.5 space-y-4">
        <nav className="space-y-1">{primaryNav.map(renderNavLink)}</nav>

        <div>
          <p className="px-3.5 mb-1.5 text-[10px] font-bold uppercase tracking-widest text-[#8470A6]">
            Operations & AI
          </p>
          <nav className="space-y-1">{operationsNav.map(renderNavLink)}</nav>
        </div>
      </div>

      <div className="mt-4 pt-3">
        <SidebarRoadCard />
      </div>
    </div>
  );

  return (
    <div className={`min-h-screen flex ${contrastMode ? "fleetflow-canvas-contrast" : "fleetflow-canvas"} transition-colors duration-300`}>
      {/* Floating Rounded Desktop Sidebar (matching Reference Image 2) */}
      <aside className="hidden lg:block w-[248px] shrink-0 p-3.5 pr-0 sticky top-0 h-screen">
        <div className="h-full rounded-[26px] bg-white/88 backdrop-blur-xl border border-[#E9DCFF] shadow-[0_18px_40px_-15px_rgba(84,36,168,0.14)] overflow-hidden">
          <SidebarContent />
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-[#251044]/35 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
          <aside className="relative w-72 max-w-[85vw] bg-white h-full z-10 shadow-2xl rounded-r-3xl">
            <button
              onClick={() => setMobileOpen(false)}
              className="absolute top-4 right-4 p-1.5 rounded-xl text-[#5A467A] hover:bg-[#F5F0FF]"
            >
              <X className="w-5 h-5" />
            </button>
            <SidebarContent />
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Navigation Bar */}
        <header className="sticky top-0 z-30 px-4 sm:px-7 pt-3.5 pb-2">
          <div className="glass-card rounded-2xl px-4 py-2.5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 flex-1 max-w-lg" ref={searchRef}>
              <button
                onClick={() => setMobileOpen(true)}
                className="lg:hidden p-2 rounded-xl bg-[#E9DCFF] text-[#5424A8]"
                aria-label="Open menu"
              >
                <Menu className="w-5 h-5" />
              </button>

              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#8470A6] absolute left-3.5 top-2.5" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onFocus={() => searchResults.length && setSearchOpen(true)}
                  onBlur={() => setTimeout(() => setSearchOpen(false), 180)}
                  placeholder="Search vehicles, shipments..."
                  className="w-full pl-10 pr-4 py-2 rounded-xl bg-[#F5F0FF]/80 border border-[#E9DCFF] focus:bg-white focus:border-[#A879F5] outline-none text-xs font-medium text-[#251044] placeholder:text-[#8470A6] transition"
                />
                {searchOpen && searchResults.length > 0 && (
                  <div className="absolute left-0 right-0 mt-2 bg-white rounded-2xl border border-[#E9DCFF] shadow-lavender-lg p-2 z-50 space-y-1">
                    {searchResults.map((hit, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onMouseDown={() => {
                          navigate(hit.to);
                          setSearchQuery("");
                          setSearchOpen(false);
                        }}
                        className="w-full text-left px-3 py-2 rounded-xl hover:bg-[#F5F0FF] flex items-center justify-between text-xs"
                      >
                        <div>
                          <p className="font-bold text-[#251044]">{hit.label}</p>
                          <p className="text-[11px] text-[#8470A6]">{hit.sub}</p>
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-[#E9DCFF] text-[#5424A8] text-[10px] font-bold">
                          {hit.type}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              {/* Lavender Tone Toggle */}
              <button
                type="button"
                onClick={() => setContrastMode((v) => !v)}
                title={contrastMode ? "Switch to Pale Lavender" : "Switch to Rich Lavender"}
                className="p-2.5 rounded-xl bg-[#F5F0FF] hover:bg-[#E9DCFF] text-[#5424A8] border border-[#E9DCFF] transition"
              >
                {contrastMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>

              {/* Notification Bell Dropdown */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setNotifOpen((o) => !o);
                    setProfileOpen(false);
                  }}
                  className="relative p-2.5 rounded-xl bg-[#F5F0FF] hover:bg-[#E9DCFF] text-[#5424A8] border border-[#E9DCFF] transition"
                  aria-label="Notifications"
                >
                  <Bell className="w-4 h-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">
                      {unreadCount}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 bg-white rounded-2xl border border-[#E9DCFF] shadow-lavender-lg p-3 z-50">
                    <div className="flex items-center justify-between pb-2 mb-2 border-b border-[#F5F0FF]">
                      <span className="text-xs font-bold text-[#251044]">Recent Alerts ({unreadCount})</span>
                      <Link
                        to="/notifications"
                        onClick={() => setNotifOpen(false)}
                        className="text-[11px] font-bold text-[#8547E8] hover:underline"
                      >
                        View All
                      </Link>
                    </div>
                    <div className="space-y-2 max-h-60 overflow-y-auto">
                      {recentNotifs.length === 0 ? (
                        <p className="text-xs text-[#8470A6] py-3 text-center">No recent alerts.</p>
                      ) : (
                        recentNotifs.map((n) => (
                          <div key={n.id} className="p-2.5 rounded-xl bg-[#F5F0FF]/70 border border-[#E9DCFF] text-xs">
                            <p className="font-bold text-[#251044]">{n.title}</p>
                            <p className="text-[11px] text-[#5A467A] line-clamp-2 mt-0.5">{n.message}</p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* User Profile Dropdown */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen((o) => !o);
                    setNotifOpen(false);
                  }}
                  className="flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-2xl bg-[#F5F0FF] hover:bg-[#E9DCFF] border border-[#E9DCFF] transition"
                >
                  <div
                    className="w-8 h-8 rounded-xl flex items-center justify-center text-white font-bold text-xs shadow-sm"
                    style={{ background: "linear-gradient(135deg, #A879F5, #5424A8)" }}
                  >
                    {user?.full_name?.[0] || "F"}
                  </div>
                  <div className="hidden sm:block text-left leading-tight">
                    <p className="text-xs font-bold text-[#251044] max-w-[110px] truncate">{user?.full_name}</p>
                    <p className="text-[10px] font-semibold text-[#8547E8]">{user?.role}</p>
                  </div>
                  <ChevronDown className="w-3.5 h-3.5 text-[#5A467A]" />
                </button>

                {profileOpen && (
                  <div className="absolute right-0 mt-2 w-52 bg-white rounded-2xl border border-[#E9DCFF] shadow-lavender-lg p-2 z-50 text-xs">
                    <div className="px-3 py-2 border-b border-[#F5F0FF] mb-1">
                      <p className="font-bold text-[#251044] truncate">{user?.full_name}</p>
                      <p className="text-[11px] text-[#8470A6] truncate">{user?.email}</p>
                    </div>
                    <Link
                      to="/settings"
                      onClick={() => setProfileOpen(false)}
                      className="flex items-center gap-2 px-3 py-2 rounded-xl hover:bg-[#F5F0FF] text-[#251044] font-semibold"
                    >
                      <User className="w-3.5 h-3.5 text-[#8547E8]" /> Profile & Settings
                    </Link>
                    <button
                      onClick={handleLogout}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-xl hover:bg-rose-50 text-rose-600 font-semibold mt-0.5"
                    >
                      <LogOut className="w-3.5 h-3.5" /> Sign Out
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-7 pb-7 pt-2 max-w-[1480px] w-full mx-auto">
          <Outlet />
        </main>
      </div>

      {/* Floating AI Voice Assistant */}
      <VoiceAssistant />
    </div>
  );
}
