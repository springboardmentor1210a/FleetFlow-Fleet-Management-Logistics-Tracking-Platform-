import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight, Eye, EyeOff, KeyRound, Lock, Mail, X } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { FleetFlowLogo } from "../components/Illustrations3D";

const DEMO_ACCOUNTS = [
  { role: "Administrator", email: "admin@fleetflow.in", pass: "Admin@123" },
  { role: "Fleet Manager", email: "manager@fleetflow.in", pass: "Manager@123" },
  { role: "Dispatcher", email: "dispatcher@fleetflow.in", pass: "Dispatch@123" },
  { role: "Driver", email: "driver@fleetflow.in", pass: "Driver@123" },
];

export default function LoginPage() {
  const { login, oauthLogin } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [email, setEmail] = useState("admin@fleetflow.in");
  const [password, setPassword] = useState("Admin@123");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const user = await login(email, password);
      if (rememberMe) localStorage.setItem("fleetflow_remember_email", email);
      addToast(`Welcome back, ${user.full_name} (${user.role})`, "success");
      navigate("/dashboard");
    } catch (err) {
      addToast(err.response?.data?.detail || "Invalid email or password.", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickDemo = async (acc) => {
    setEmail(acc.email);
    setPassword(acc.pass);
    setSubmitting(true);
    try {
      const user = await login(acc.email, acc.pass);
      addToast(`Signed in as ${user.role}`, "success");
      navigate("/dashboard");
    } catch (err) {
      addToast(err.response?.data?.detail || "Demo login failed.", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleOAuthProvider = async (provider) => {
    setSubmitting(true);
    try {
      const user = await oauthLogin({
        provider,
        email: `sso.${provider}@fleetflow.in`,
        full_name: `Ananya Iyer (${provider.toUpperCase()} SSO)`,
        role: "Dispatcher",
      });
      addToast(`Signed in via ${provider.toUpperCase()} OAuth2`, "success");
      navigate("/dashboard");
    } catch {
      addToast("OAuth2 SSO sign-in failed.", "error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen fleetflow-canvas flex items-center justify-center p-4 sm:p-6">
      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="w-full max-w-4xl rounded-[32px] overflow-hidden bg-white shadow-lavender-lg border border-[#E9DCFF] grid md:grid-cols-12"
      >
        {/* Left Split-Screen 3D Visual Panel (Matching Reference Image 1) */}
        <div className="md:col-span-5 relative bg-gradient-to-br from-[#251044] via-[#3F1B78] to-[#5424A8] text-white p-7 flex flex-col justify-between min-h-[280px] md:min-h-[560px] overflow-hidden">
          <img
            src="/assets/login-3d-pin.jpg"
            alt="FleetFlow 3D GPS Pin"
            className="absolute inset-0 w-full h-full object-cover opacity-85"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#251044]/75 via-transparent to-[#251044]/85" />

          <div className="relative z-10">
            <Link to="/">
              <FleetFlowLogo dark subtitle="Your Fleet. Our Priority." />
            </Link>
          </div>

          <div className="relative z-10 mt-auto pt-12">
            <span className="inline-block px-3 py-1 rounded-full bg-white/15 backdrop-blur-md border border-[#D5BCFF]/30 text-[11px] font-bold text-[#E9DCFF]">
              India Logistics Network
            </span>
            <h2 className="text-2xl font-extrabold mt-2 leading-tight">
              Smarter Fleet Visibility Across India
            </h2>
            <p className="text-xs text-[#E9DCFF]/90 mt-1.5">
              JWT &amp; OAuth2 secured command console for Fleet Managers, Dispatchers, Drivers, and Admins.
            </p>
          </div>
        </div>

        {/* Right Pale Lavender Sign-In Form */}
        <div className="md:col-span-7 p-7 sm:p-10 flex flex-col justify-center bg-gradient-to-br from-white via-[#FAF7FF] to-[#F5F0FF]">
          <div className="mb-6">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#251044]">Welcome Back!</h1>
            <p className="text-xs text-[#5A467A] mt-1">Sign in to continue your logistics journey</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-[#251044] mb-1.5">Email Address</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#8470A6] absolute left-3.5 top-3" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-2xl bg-white border border-[#E9DCFF] focus:border-[#8547E8] focus:ring-2 focus:ring-[#E9DCFF] outline-none text-sm text-[#251044]"
                  placeholder="name@fleetflow.in"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#251044] mb-1.5">Password</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#8470A6] absolute left-3.5 top-3" />
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-10 pr-10 py-2.5 rounded-2xl bg-white border border-[#E9DCFF] focus:border-[#8547E8] focus:ring-2 focus:ring-[#E9DCFF] outline-none text-sm text-[#251044]"
                  placeholder="Enter password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3.5 top-2.5 text-[#8470A6] hover:text-[#5424A8]"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs">
              <label className="flex items-center gap-2 text-[#5A467A] font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="accent-[#8547E8] rounded"
                />
                Remember me
              </label>
              <button
                type="button"
                onClick={() => setForgotOpen(true)}
                className="font-bold text-[#8547E8] hover:underline"
              >
                Forgot password?
              </button>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="btn-violet w-full py-3 rounded-full text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {submitting ? "Signing in..." : "Sign In"} <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {/* OAuth2 Social Continue Row */}
          <div className="mt-5">
            <div className="relative flex items-center justify-center my-3">
              <div className="border-t border-[#E9DCFF] w-full" />
              <span className="px-3 text-[11px] font-semibold text-[#8470A6] bg-[#FAF7FF] whitespace-nowrap">
                or continue with
              </span>
              <div className="border-t border-[#E9DCFF] w-full" />
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              {[
                { id: "google", label: "Google" },
                { id: "github", label: "GitHub" },
                { id: "apple", label: "SSO" },
              ].map((prov) => (
                <button
                  key={prov.id}
                  type="button"
                  disabled={submitting}
                  onClick={() => handleOAuthProvider(prov.id)}
                  className="py-2 rounded-2xl bg-white border border-[#E9DCFF] hover:border-[#A879F5] hover:bg-[#F5F0FF] text-xs font-bold text-[#251044] transition shadow-sm"
                >
                  {prov.label}
                </button>
              ))}
            </div>
          </div>

          {/* Seeded Role Quick-Fill */}
          <div className="mt-5 pt-4 border-t border-[#E9DCFF]">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#8470A6] flex items-center gap-1.5 mb-2">
              <KeyRound className="w-3.5 h-3.5 text-[#8547E8]" /> Demo Role Quick Sign-In
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.role}
                  type="button"
                  onClick={() => handleQuickDemo(acc)}
                  className="px-2.5 py-1.5 rounded-xl bg-[#F5F0FF] hover:bg-[#E9DCFF] border border-[#E9DCFF] text-[11px] font-bold text-[#5424A8] truncate transition"
                >
                  {acc.role}
                </button>
              ))}
            </div>
          </div>

          <p className="text-center text-xs text-[#5A467A] mt-5">
            Don&apos;t have an account?{" "}
            <Link to="/register" className="font-extrabold text-[#8547E8] hover:underline">
              Sign Up
            </Link>
          </p>
        </div>
      </motion.div>

      {/* Forgot Password Modal */}
      {forgotOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#251044]/40 backdrop-blur-sm">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 border border-[#E9DCFF] shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-extrabold text-[#251044]">Reset Password</h3>
              <button onClick={() => setForgotOpen(false)}><X className="w-4 h-4 text-[#8470A6]" /></button>
            </div>
            <p className="text-xs text-[#5A467A] mb-3">
              Enter your FleetFlow account email. For seeded demo accounts, use the quick role buttons or contact your Administrator.
            </p>
            <input
              type="email"
              value={resetEmail}
              onChange={(e) => setResetEmail(e.target.value)}
              placeholder="name@fleetflow.in"
              className="w-full p-2.5 rounded-xl border border-[#E9DCFF] text-xs mb-3 outline-none focus:border-[#8547E8]"
            />
            <button
              type="button"
              onClick={() => {
                addToast(
                  resetEmail
                    ? `Password reset guidance logged for ${resetEmail}.`
                    : "Enter an email address first.",
                  resetEmail ? "info" : "warning"
                );
                if (resetEmail) setForgotOpen(false);
              }}
              className="btn-violet w-full py-2.5 rounded-full text-xs font-bold"
            >
              Request Reset Link
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
