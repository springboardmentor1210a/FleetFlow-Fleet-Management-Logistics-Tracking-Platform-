import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight, Building2, Eye, EyeOff, Lock, Mail, Phone, User } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { FleetFlowLogo } from "../components/Illustrations3D";

export default function RegisterPage() {
  const { register } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    full_name: "",
    email: "",
    password: "",
    role: "Dispatcher",
    phone: "",
    department: "Operations",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const user = await register(form);
      addToast(`Account created for ${user.full_name}!`, "success");
      navigate("/dashboard");
    } catch (err) {
      addToast(err.response?.data?.detail || "Registration failed.", "error");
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
        {/* Left Split-Screen 3D Visual Panel */}
        <div className="md:col-span-5 relative bg-gradient-to-br from-[#251044] via-[#3F1B78] to-[#5424A8] text-white p-7 flex flex-col justify-between min-h-[240px] md:min-h-[580px] overflow-hidden">
          <img
            src="/assets/login-3d-pin.jpg"
            alt="FleetFlow 3D Pin"
            className="absolute inset-0 w-full h-full object-cover opacity-85"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#251044]/75 via-transparent to-[#251044]/85" />

          <div className="relative z-10">
            <Link to="/">
              <FleetFlowLogo dark subtitle="Join FleetFlow India" />
            </Link>
          </div>

          <div className="relative z-10 mt-auto pt-10">
            <h2 className="text-2xl font-extrabold leading-tight">
              Launch Your Role-Based Workspace
            </h2>
            <p className="text-xs text-[#E9DCFF]/90 mt-1.5">
              Choose Administrator, Fleet Manager, Dispatcher, or Driver access protected by JWT &amp; RBAC.
            </p>
          </div>
        </div>

        {/* Right Pale Lavender Sign-Up Form */}
        <div className="md:col-span-7 p-7 sm:p-10 flex flex-col justify-center bg-gradient-to-br from-white via-[#FAF7FF] to-[#F5F0FF]">
          <div className="mb-5">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#251044]">Create Account</h1>
            <p className="text-xs text-[#5A467A] mt-1">Register to access the FleetFlow platform</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label className="block text-xs font-bold text-[#251044] mb-1">Full Name</label>
              <div className="relative">
                <User className="w-4 h-4 text-[#8470A6] absolute left-3.5 top-3" />
                <input
                  type="text"
                  required
                  minLength={2}
                  value={form.full_name}
                  onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-2xl bg-white border border-[#E9DCFF] focus:border-[#8547E8] outline-none text-sm"
                  placeholder="Madhumitha A"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#251044] mb-1">Work Email</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#8470A6] absolute left-3.5 top-3" />
                <input
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-2xl bg-white border border-[#E9DCFF] focus:border-[#8547E8] outline-none text-sm"
                  placeholder="name@company.in"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-[#251044] mb-1">Role</label>
                <select
                  value={form.role}
                  onChange={(e) => setForm({ ...form, role: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-2xl bg-white border border-[#E9DCFF] focus:border-[#8547E8] outline-none text-sm font-medium"
                >
                  <option value="Dispatcher">Dispatcher</option>
                  <option value="Fleet Manager">Fleet Manager</option>
                  <option value="Driver">Driver</option>
                  <option value="Administrator">Administrator</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#251044] mb-1">Phone</label>
                <div className="relative">
                  <Phone className="w-3.5 h-3.5 text-[#8470A6] absolute left-3 top-3" />
                  <input
                    type="text"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    className="w-full pl-8 pr-3 py-2.5 rounded-2xl bg-white border border-[#E9DCFF] focus:border-[#8547E8] outline-none text-sm"
                    placeholder="+91 98..."
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#251044] mb-1">Department / Hub</label>
              <div className="relative">
                <Building2 className="w-4 h-4 text-[#8470A6] absolute left-3.5 top-3" />
                <input
                  type="text"
                  value={form.department}
                  onChange={(e) => setForm({ ...form, department: e.target.value })}
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-2xl bg-white border border-[#E9DCFF] focus:border-[#8547E8] outline-none text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#251044] mb-1">Password (min 6 chars)</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#8470A6] absolute left-3.5 top-3" />
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={6}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  className="w-full pl-10 pr-10 py-2.5 rounded-2xl bg-white border border-[#E9DCFF] focus:border-[#8547E8] outline-none text-sm"
                  placeholder="Create a strong password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3.5 top-2.5 text-[#8470A6] hover:text-[#5424A8]"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="btn-violet w-full py-3 rounded-full text-sm font-bold flex items-center justify-center gap-2 mt-2"
            >
              {submitting ? "Creating account..." : "Create Account"} <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <p className="text-center text-xs text-[#5A467A] mt-5">
            Already registered?{" "}
            <Link to="/login" className="font-extrabold text-[#8547E8] hover:underline">
              Sign In
            </Link>
          </p>
        </div>
      </motion.div>
    </div>
  );
}
