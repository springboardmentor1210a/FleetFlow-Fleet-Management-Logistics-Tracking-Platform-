import React, { useState } from "react";
import { Lock, Save, Settings, User } from "lucide-react";
import apiClient from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import PageHeader from "../components/PageHeader";
import { PageTransition } from "../components/MotionPrimitives";

export default function SettingsPage() {
  const { user, updateUser } = useAuth();
  const { addToast } = useToast();

  const [profile, setProfile] = useState({
    full_name: user?.full_name || "",
    phone: user?.phone || "",
    department: user?.department || "",
    notification_prefs: user?.notification_prefs || {
      email_alerts: true,
      sms_alerts: true,
      push_alerts: true,
      maintenance_reminders: true,
      delay_alerts: true,
    },
  });

  const [passwords, setPasswords] = useState({
    current_password: "",
    new_password: "",
  });

  const saveProfile = async (e) => {
    e.preventDefault();
    try {
      const res = await apiClient.put("/auth/profile", profile);
      updateUser(res.data);
      addToast("Profile and account settings saved.", "success");
    } catch {
      addToast("Could not update profile.", "error");
    }
  };

  const changePassword = async (e) => {
    e.preventDefault();
    try {
      await apiClient.post("/auth/change-password", passwords);
      addToast("Password updated successfully!", "success");
      setPasswords({ current_password: "", new_password: "" });
    } catch (err) {
      addToast(err.response?.data?.detail || "Password change failed.", "error");
    }
  };

  const togglePref = (key) => {
    setProfile((p) => ({
      ...p,
      notification_prefs: {
        ...p.notification_prefs,
        [key]: !p.notification_prefs?.[key],
      },
    }));
  };

  return (
    <PageTransition className="space-y-5 max-w-4xl">
      <PageHeader
        icon={Settings}
        title="Account Settings & Security"
        subtitle="Manage your profile details, notification channels, and password"
      />

      <div className="grid md:grid-cols-2 gap-5">
        <form onSubmit={saveProfile} className="lavender-card rounded-[28px] p-6 space-y-4 text-xs">
          <h2 className="text-base font-extrabold text-[#251044] flex items-center gap-2">
            <User className="w-4 h-4 text-[#8547E8]" /> Profile &amp; Preferences
          </h2>

          <div>
            <label className="font-bold block mb-1">Full Name</label>
            <input required value={profile.full_name} onChange={(e) => setProfile({ ...profile, full_name: e.target.value })} className="w-full p-2.5 rounded-xl border border-[#E9DCFF]" />
          </div>
          <div>
            <label className="font-bold block mb-1">Email (Read-Only)</label>
            <input disabled value={user?.email || ""} className="w-full p-2.5 rounded-xl bg-[#F5F0FF] border border-[#E9DCFF] text-[#8470A6]" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-bold block mb-1">Phone</label>
              <input value={profile.phone} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} className="w-full p-2.5 rounded-xl border border-[#E9DCFF]" />
            </div>
            <div>
              <label className="font-bold block mb-1">Department</label>
              <input value={profile.department} onChange={(e) => setProfile({ ...profile, department: e.target.value })} className="w-full p-2.5 rounded-xl border border-[#E9DCFF]" />
            </div>
          </div>

          <div className="pt-2 space-y-2">
            <p className="font-bold text-[#251044]">Alert Channels</p>
            {[
              ["push_alerts", "In-App WebSocket Push Alerts"],
              ["email_alerts", "Email Notifications"],
              ["sms_alerts", "SMS Notifications"],
              ["maintenance_reminders", "Maintenance Reminders"],
            ].map(([key, label]) => (
              <label key={key} className="flex items-center justify-between p-2.5 rounded-xl bg-[#F5F0FF] border border-[#E9DCFF] cursor-pointer">
                <span className="font-semibold text-[#251044]">{label}</span>
                <input
                  type="checkbox"
                  checked={Boolean(profile.notification_prefs?.[key])}
                  onChange={() => togglePref(key)}
                  className="accent-[#8547E8] w-4 h-4"
                />
              </label>
            ))}
          </div>

          <button type="submit" className="btn-violet w-full py-2.5 rounded-full font-bold flex items-center justify-center gap-1.5">
            <Save className="w-4 h-4" /> Save Profile Settings
          </button>
        </form>

        <form onSubmit={changePassword} className="lavender-card rounded-[28px] p-6 space-y-4 text-xs h-fit">
          <h2 className="text-base font-extrabold text-[#251044] flex items-center gap-2">
            <Lock className="w-4 h-4 text-[#8547E8]" /> Password Management
          </h2>
          <div>
            <label className="font-bold block mb-1">Current Password</label>
            <input type="password" required value={passwords.current_password} onChange={(e) => setPasswords({ ...passwords, current_password: e.target.value })} className="w-full p-2.5 rounded-xl border border-[#E9DCFF]" />
          </div>
          <div>
            <label className="font-bold block mb-1">New Password (min 6 chars)</label>
            <input type="password" required minLength={6} value={passwords.new_password} onChange={(e) => setPasswords({ ...passwords, new_password: e.target.value })} className="w-full p-2.5 rounded-xl border border-[#E9DCFF]" />
          </div>
          <button type="submit" className="btn-lavender-soft w-full py-2.5 rounded-full font-bold border border-[#D5BCFF]">
            Update Password
          </button>
        </form>
      </div>
    </PageTransition>
  );
}
