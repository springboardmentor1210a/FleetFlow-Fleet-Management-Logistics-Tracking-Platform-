import React, { useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  ArrowRight,
  BarChart3,
  BellRing,
  BrainCircuit,
  CheckCircle2,
  Compass,
  FileSpreadsheet,
  Fuel,
  Leaf,
  MapPin,
  Navigation,
  PackageCheck,
  Play,
  ShieldCheck,
  Sparkles,
  Star,
  Truck,
  Users,
  Wrench,
  X,
} from "lucide-react";
import { FleetFlowLogo } from "../components/Illustrations3D";
import { GlossyIcon3D } from "../components/MotionPrimitives";

const POWERFUL_FEATURES = [
  {
    icon: MapPin,
    title: "Real-Time Vehicle Tracking",
    desc: "Live GPS telemetry across 22+ Indian hubs with WebSocket streaming and strict India geofencing.",
  },
  {
    icon: Navigation,
    title: "Smart Route Optimization",
    desc: "Traffic-aware Shortest, Fastest, Traffic Avoidance, and Fuel-Efficient corridor calculations.",
  },
  {
    icon: BarChart3,
    title: "Advanced Analytics",
    desc: "Separate Fleet, Logistics, and Admin dashboards with live utilization and SLA charts.",
  },
  {
    icon: Wrench,
    title: "Predictive Maintenance",
    desc: "Oil, Tire, Engine, Brake, and General Inspection tracking with AI wear-risk scoring.",
  },
  {
    icon: BellRing,
    title: "Instant Alerts & Notifications",
    desc: "Real-time Push, Email, and SMS alerts for delays, assignments, and overdue service.",
  },
  {
    icon: FileSpreadsheet,
    title: "PDF & Excel Reporting",
    desc: "Export audit-ready Fleet, Fuel, Driver, Delivery, and Maintenance reports in one click.",
  },
];

const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Onboard Vehicles & Drivers",
    desc: "Register Indian trucks, verify HMV/LMV licenses, and map home hubs in seconds.",
  },
  {
    step: "02",
    title: "Optimize National Corridors",
    desc: "Compare 4 routing modes across NH-44, NH-48, and NH-544 with live traffic weights.",
  },
  {
    step: "03",
    title: "Stream Telemetry & ETAs",
    desc: "Track live coordinates over WebSockets and monitor AI delay and maintenance advisories.",
  },
  {
    step: "04",
    title: "Analyze & Export Reports",
    desc: "Inspect Fleet, Logistics, and Admin dashboards and export PDF or Excel summaries.",
  },
];

export default function LandingPage() {
  const [demoOpen, setDemoOpen] = useState(false);

  return (
    <div className="min-h-screen fleetflow-canvas text-[#251044] overflow-x-hidden">
      {/* HERO WRAPPER inspired by Reference Image 1 */}
      <div className="relative bg-gradient-to-br from-[#251044] via-[#3A1772] to-[#5424A8] text-white overflow-hidden">
        {/* Background 3D Rendered Hero Illustration */}
        <motion.div
          initial={{ scale: 1.06, opacity: 0.7 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 1.1, ease: "easeOut" }}
          className="absolute inset-0"
        >
          <img
            src="/assets/hero-3d-landing.jpg"
            alt="FleetFlow 3D Futuristic Logistics Truck"
            className="w-full h-full object-cover object-center opacity-75"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#251044]/95 via-[#251044]/70 to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#251044] via-transparent to-[#251044]/50" />
        </motion.div>

        {/* Top Navigation Bar */}
        <header className="relative z-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex items-center justify-between gap-4">
          <Link to="/">
            <FleetFlowLogo dark subtitle="India Logistics AI" />
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-semibold text-[#E9DCFF]">
            <a href="#features" className="hover:text-white transition">Features</a>
            <a href="#tracking-showcase" className="hover:text-white transition">Solutions</a>
            <a href="#analytics-preview" className="hover:text-white transition">Analytics</a>
            <a href="#how-it-works" className="hover:text-white transition">Workflow</a>
          </nav>

          <div className="flex items-center gap-3">
            <Link
              to="/login"
              className="px-4 py-2 rounded-full text-sm font-bold text-[#E9DCFF] hover:text-white hover:bg-white/10 transition"
            >
              Sign In
            </Link>
            <Link
              to="/register"
              className="px-5 py-2.5 rounded-full bg-gradient-to-r from-[#A879F5] to-[#8547E8] hover:brightness-110 text-white text-sm font-bold flex items-center gap-1.5 shadow-[0_8px_24px_-4px_rgba(168,121,245,0.65)] transition"
            >
              Get Started <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </header>

        {/* Hero Main Content */}
        <section className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-28 sm:pt-12 sm:pb-32">
          <div className="grid lg:grid-cols-12 gap-8 items-center">
            <motion.div
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7 }}
              className="lg:col-span-7 space-y-5"
            >
              <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/10 backdrop-blur-md border border-[#D5BCFF]/35 text-[#E9DCFF] text-xs font-bold">
                <Sparkles className="w-3.5 h-3.5 text-[#D5BCFF]" />
                <span>Smarter Logistics. A Greener Tomorrow.</span>
              </div>

              <h1 className="text-5xl sm:text-6xl lg:text-[4.25rem] font-extrabold tracking-tight leading-[1.03]">
                Fleet<span className="text-[#D5BCFF]">Flow</span>
              </h1>

              <p className="text-xl sm:text-2xl font-bold text-[#F5F0FF] max-w-xl leading-snug">
                Intelligent Fleet &amp; Logistics Management Platform
              </p>

              <p className="text-sm font-bold tracking-[0.2em] uppercase text-[#D5BCFF]">
                Track &bull; Optimize &bull; Deliver
              </p>

              <p className="text-sm sm:text-base text-[#E9DCFF]/90 max-w-lg leading-relaxed">
                Experience next-gen Indian fleet management with AI-powered predictive maintenance,
                real-time WebSocket GPS tracking, traffic-aware corridor routing, and role-based analytics.
              </p>

              <div className="flex flex-wrap items-center gap-3.5 pt-2">
                <Link
                  to="/register"
                  className="px-6 py-3.5 rounded-full bg-gradient-to-r from-[#A879F5] via-[#8547E8] to-[#5424A8] text-white text-sm font-bold flex items-center gap-2 shadow-[0_12px_30px_-6px_rgba(168,121,245,0.7)] hover:scale-[1.02] transition"
                >
                  Get Started <ArrowRight className="w-4 h-4" />
                </Link>
                <button
                  type="button"
                  onClick={() => setDemoOpen(true)}
                  className="px-6 py-3.5 rounded-full bg-white/15 backdrop-blur-md border border-[#D5BCFF]/40 hover:bg-white/25 text-white text-sm font-bold flex items-center gap-2 transition"
                >
                  <span className="w-5 h-5 rounded-full bg-white text-[#5424A8] flex items-center justify-center">
                    <Play className="w-2.5 h-2.5 fill-current ml-0.5" />
                  </span>
                  Watch Demo
                </button>
              </div>
            </motion.div>

            {/* Floating Live Telemetry Pill matching Reference Image 1 */}
            <div className="lg:col-span-5 hidden lg:flex flex-col items-end justify-center gap-4">
              <motion.div
                animate={{ y: [0, -10, 0] }}
                transition={{ duration: 4.5, repeat: Infinity, ease: "easeInOut" }}
                className="px-5 py-3.5 rounded-2xl bg-[#251044]/75 backdrop-blur-xl border border-[#D5BCFF]/35 shadow-2xl"
              >
                <div className="flex items-center gap-2.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
                  <div>
                    <p className="text-xs font-bold text-white">Live Tracking Active</p>
                    <p className="text-[11px] text-[#D5BCFF]">Chennai &bull; Erode &bull; Bengaluru &bull; Mumbai</p>
                  </div>
                </div>
              </motion.div>

              <motion.div
                animate={{ y: [0, 8, 0] }}
                transition={{ duration: 5.5, repeat: Infinity, ease: "easeInOut" }}
                className="px-5 py-3.5 rounded-2xl bg-white/15 backdrop-blur-xl border border-[#D5BCFF]/35 shadow-xl mr-8"
              >
                <p className="text-[11px] font-bold text-[#D5BCFF]">AI Corridor Optimization</p>
                <p className="text-sm font-extrabold text-white mt-0.5">4 Routing Solvers + India Geofence</p>
              </motion.div>
            </div>
          </div>
        </section>
      </div>

      {/* FLOATING GLASS STATS BAR (Transitioning into Pale Lavender Workspace) */}
      <section className="relative z-20 max-w-6xl mx-auto px-4 sm:px-6 -mt-14">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="glass-card rounded-[28px] p-5 sm:p-7 grid grid-cols-2 lg:grid-cols-4 gap-5"
        >
          {[
            { icon: Truck, label: "22+ Indian Hubs", sub: "TN, KL, KA, AP, TS, MH, DL", tone: "violet" },
            { icon: PackageCheck, label: "97.4% On-Time SLA", sub: "Corridor ETA Tracking", tone: "emerald" },
            { icon: Leaf, label: "18% Fuel Savings", sub: "Fuel-Efficient Highway Solver", tone: "soft" },
            { icon: Star, label: "4.9/5 Fleet Score", sub: "Driver Safety & Health AI", tone: "amber" },
          ].map((stat) => (
            <div key={stat.label} className="flex items-center gap-3.5">
              <GlossyIcon3D icon={stat.icon} tone={stat.tone} size="lg" />
              <div>
                <p className="text-base sm:text-lg font-extrabold text-[#251044]">{stat.label}</p>
                <p className="text-xs font-medium text-[#5A467A]">{stat.sub}</p>
              </div>
            </div>
          ))}
        </motion.div>
      </section>

      {/* POWERFUL FEATURES SECTION (Pale Lavender Cards + 3D Purple Icons) */}
      <section id="features" className="py-16 sm:py-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#E9DCFF] text-[#5424A8] text-xs font-bold">
            <Compass className="w-3.5 h-3.5" /> Powerful Features
          </span>
          <h2 className="text-3xl sm:text-4xl font-extrabold mt-3 text-[#251044]">
            Everything You Need for Seamless Fleet Operations
          </h2>
          <p className="text-sm sm:text-base text-[#5A467A] mt-3">
            Every logistics workflow unified into one translucent, pale-lavender SaaS platform built for Indian transport corridors.
          </p>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {POWERFUL_FEATURES.map((f, idx) => (
            <motion.div
              key={f.title}
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: idx * 0.05 }}
              whileHover={{ y: -4 }}
              className="lavender-card rounded-[26px] p-6"
            >
              <GlossyIcon3D icon={f.icon} tone="violet" size="lg" />
              <h3 className="text-lg font-bold text-[#251044] mt-4">{f.title}</h3>
              <p className="text-sm text-[#5A467A] mt-2 leading-relaxed">{f.desc}</p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* SEE FLEETFLOW IN ACTION + LIVE TRACKING SHOWCASE */}
      <section id="tracking-showcase" className="py-10 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
        <div className="glass-card rounded-[32px] p-6 sm:p-10 grid lg:grid-cols-12 gap-8 items-center overflow-hidden relative">
          <div className="lg:col-span-5 space-y-4">
            <span className="px-3 py-1 rounded-full bg-[#E9DCFF] text-[#5424A8] text-xs font-bold">
              See FleetFlow in Action
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#251044]">
              A Smarter Way to Manage Your Indian Fleet
            </h2>
            <p className="text-sm text-[#5A467A] leading-relaxed">
              Monitor live vehicle speeds, fuel levels, shipment milestones, and explainable AI maintenance advisories inside a single real-time command center.
            </p>
            <div className="space-y-2 text-xs font-semibold text-[#251044]">
              <p className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-[#8547E8]" /> India-only geofence validation (6.5°N–37.5°N)</p>
              <p className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-[#8547E8]" /> Clear distinction between simulated &amp; hardware GPS</p>
              <p className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-[#8547E8]" /> Separate Fleet, Logistics &amp; Admin dashboards</p>
            </div>
            <div className="pt-2 flex flex-wrap gap-3">
              <Link to="/login" className="btn-violet px-6 py-3 rounded-full text-sm font-bold inline-flex items-center gap-2">
                Explore Dashboard <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="rounded-3xl overflow-hidden border border-[#D5BCFF] shadow-lavender-lg bg-white">
              <img
                src="/assets/banner-3d-truck.jpg"
                alt="FleetFlow 3D Truck Corridor"
                className="w-full h-56 sm:h-64 object-cover"
              />
              <div className="p-4 sm:p-5 grid grid-cols-3 gap-3 bg-[#F5F0FF]/80">
                <div className="bg-white rounded-2xl p-3 border border-[#E9DCFF]">
                  <p className="text-[11px] font-semibold text-[#8470A6]">Active Corridor</p>
                  <p className="text-sm font-extrabold text-[#251044] mt-0.5">Chennai → BLR</p>
                </div>
                <div className="bg-white rounded-2xl p-3 border border-[#E9DCFF]">
                  <p className="text-[11px] font-semibold text-[#8470A6]">Route Solver</p>
                  <p className="text-sm font-extrabold text-[#8547E8] mt-0.5">Traffic Avoid</p>
                </div>
                <div className="bg-white rounded-2xl p-3 border border-[#E9DCFF]">
                  <p className="text-[11px] font-semibold text-[#8470A6]">Exports</p>
                  <p className="text-sm font-extrabold text-emerald-600 mt-0.5">PDF &amp; Excel</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ANALYTICS & PREDICTIVE MAINTENANCE PREVIEW */}
      <section id="analytics-preview" className="py-14 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="lavender-card rounded-[28px] p-6 sm:p-8 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="px-3 py-1 rounded-full bg-[#E9DCFF] text-[#5424A8] text-xs font-bold">
                  Predictive Maintenance &amp; AI
                </span>
                <BrainCircuit className="w-5 h-5 text-[#8547E8]" />
              </div>
              <h3 className="text-2xl font-extrabold text-[#251044]">Explainable Fleet Intelligence</h3>
              <p className="text-sm text-[#5A467A] mt-2">
                Every maintenance risk score, delay prediction, and fuel efficiency alert includes plain-English factor explanations.
              </p>
            </div>

            <div className="mt-6 grid grid-cols-2 gap-3">
              <div className="p-4 rounded-2xl bg-[#F5F0FF] border border-[#E9DCFF]">
                <Fuel className="w-5 h-5 text-[#8547E8] mb-2" />
                <p className="text-xl font-extrabold text-[#251044]">Fuel Insights</p>
                <p className="text-xs text-[#5A467A] mt-0.5">Detect efficiency drift per vehicle</p>
              </div>
              <div className="p-4 rounded-2xl bg-[#F5F0FF] border border-[#E9DCFF]">
                <ShieldCheck className="w-5 h-5 text-emerald-600 mb-2" />
                <p className="text-xl font-extrabold text-[#251044]">4 RBAC Roles</p>
                <p className="text-xs text-[#5A467A] mt-0.5">Admin, Manager, Dispatcher, Driver</p>
              </div>
            </div>
          </div>

          <div className="rounded-[28px] bg-gradient-to-br from-[#A879F5] via-[#8547E8] to-[#5424A8] p-6 sm:p-8 text-white shadow-lavender-lg relative overflow-hidden flex flex-col justify-between">
            <div className="relative z-10 max-w-sm">
              <span className="px-3 py-1 rounded-full bg-white/20 text-white text-xs font-bold">
                Autonomous Dispatch Ready
              </span>
              <h3 className="text-2xl font-extrabold mt-3">Smarter Logistics with FleetFlow</h3>
              <p className="text-sm text-[#E9DCFF] mt-2">
                FastAPI + PostgreSQL + Redis + Celery + WebSockets built for enterprise reliability and cloud scaling.
              </p>
              <Link
                to="/register"
                className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white text-[#5424A8] text-xs font-extrabold hover:bg-[#F5F0FF] transition"
              >
                Launch Workspace <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
            <img
              src="/assets/drone-3d-parcel.jpg"
              alt="3D Delivery Drone"
              className="mt-4 lg:mt-0 lg:absolute lg:right-0 lg:bottom-0 lg:w-64 h-44 object-cover rounded-2xl lg:rounded-none lg:rounded-tl-3xl opacity-95"
            />
          </div>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section id="how-it-works" className="py-12 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
        <div className="text-center max-w-xl mx-auto mb-10">
          <span className="text-xs font-bold uppercase tracking-widest text-[#8547E8]">How FleetFlow Works</span>
          <h2 className="text-3xl font-extrabold mt-2 text-[#251044]">Four Steps from Dispatch to Delivery</h2>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {WORKFLOW_STEPS.map((w) => (
            <div key={w.step} className="lavender-card rounded-[24px] p-6">
              <span className="text-3xl font-extrabold text-[#D5BCFF]">{w.step}</span>
              <h3 className="text-base font-bold text-[#251044] mt-2">{w.title}</h3>
              <p className="text-xs text-[#5A467A] mt-2 leading-relaxed">{w.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* CTA + FOOTER */}
      <section className="py-10 px-4 sm:px-6 lg:px-8 max-w-5xl mx-auto">
        <div className="rounded-[32px] bg-gradient-to-r from-[#8547E8] via-[#6D28D9] to-[#5424A8] p-8 sm:p-12 text-white text-center shadow-lavender-lg">
          <h2 className="text-2xl sm:text-4xl font-extrabold">Transform Your Fleet Operations Today</h2>
          <p className="text-[#E9DCFF] text-sm sm:text-base mt-3 max-w-xl mx-auto">
            Sign in with pre-seeded Tamil Nadu, Karnataka, Kerala, Maharashtra &amp; Delhi corridors or create your own organization account.
          </p>
          <div className="flex flex-wrap justify-center gap-4 mt-7">
            <Link to="/login" className="px-6 py-3 rounded-full bg-white text-[#5424A8] font-extrabold text-sm hover:bg-[#F5F0FF] transition">
              Sign In to Console
            </Link>
            <Link to="/register" className="px-6 py-3 rounded-full bg-white/15 border border-[#D5BCFF]/50 text-white font-bold text-sm hover:bg-white/25 transition">
              Create Account
            </Link>
          </div>
        </div>
      </section>

      <footer className="bg-[#251044] text-[#E9DCFF] mt-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 grid sm:grid-cols-3 gap-6 items-center">
          <div>
            <FleetFlowLogo dark size="sm" subtitle="Drive Smart. Deliver Better." />
          </div>
          <p className="text-xs text-[#D5BCFF]/80 text-center">
            &copy; 2026 FleetFlow — Intelligent Fleet &amp; India Logistics Platform.
          </p>
          <div className="flex justify-center sm:justify-end gap-5 text-xs font-semibold">
            <Link to="/login" className="hover:text-white">Login</Link>
            <Link to="/register" className="hover:text-white">Register</Link>
            <a href="#features" className="hover:text-white">Features</a>
          </div>
        </div>
      </footer>

      {/* Watch Demo Modal */}
      {demoOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#251044]/50 backdrop-blur-sm">
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-white rounded-[28px] max-w-2xl w-full p-6 sm:p-8 shadow-2xl border border-[#E9DCFF]"
          >
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <GlossyIcon3D icon={Play} tone="violet" />
                <h3 className="text-lg font-extrabold text-[#251044]">FleetFlow Live Platform Tour</h3>
              </div>
              <button onClick={() => setDemoOpen(false)} className="p-2 rounded-xl hover:bg-[#F5F0FF] text-[#5A467A]">
                <X className="w-5 h-5" />
              </button>
            </div>
            <img src="/assets/banner-3d-truck.jpg" alt="Demo Preview" className="w-full h-40 object-cover rounded-2xl mb-4 border border-[#E9DCFF]" />
            <div className="grid sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3.5 rounded-2xl bg-[#F5F0FF] border border-[#E9DCFF]">
                <p className="font-bold text-[#251044]">1. 4 Role Workspaces</p>
                <p className="text-[#5A467A] mt-1">Instant demo sign-in for Admin, Fleet Manager, Dispatcher &amp; Driver.</p>
              </div>
              <div className="p-3.5 rounded-2xl bg-[#F5F0FF] border border-[#E9DCFF]">
                <p className="font-bold text-[#251044]">2. Live India Tracking</p>
                <p className="text-[#5A467A] mt-1">OpenStreetMap + WebSocket telemetry across 22 Indian logistics hubs.</p>
              </div>
              <div className="p-3.5 rounded-2xl bg-[#F5F0FF] border border-[#E9DCFF]">
                <p className="font-bold text-[#251044]">3. AI + PDF/Excel</p>
                <p className="text-[#5A467A] mt-1">Explainable maintenance &amp; delay predictions plus instant exports.</p>
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-3">
              <button onClick={() => setDemoOpen(false)} className="px-4 py-2 rounded-xl text-xs font-bold text-[#5A467A] hover:bg-[#F5F0FF]">
                Close
              </button>
              <Link to="/login" className="btn-violet px-6 py-2.5 rounded-full text-xs font-bold">
                Open Live App &rarr;
              </Link>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
}
