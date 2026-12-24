import React, { useEffect, useState } from "react";
import { Bell, CheckCheck, Mail, MessageSquare, Send, Smartphone, X } from "lucide-react";
import apiClient from "../api/client";
import { useToast } from "../context/ToastContext";
import PageHeader from "../components/PageHeader";
import { PageTransition } from "../components/MotionPrimitives";
import { formatDateTime } from "../utils/indiaCities";

export default function NotificationsPage() {
  const { addToast } = useToast();
  const [items, setItems] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [channelFilter, setChannelFilter] = useState("");
  const [showDispatch, setShowDispatch] = useState(false);

  const [form, setForm] = useState({
    title: "",
    message: "",
    category: "Shipment Update",
    channel: "Push",
    severity: "info",
    recipient_email: "",
  });

  const loadData = async () => {
    try {
      const q = channelFilter ? `?channel=${channelFilter}` : "";
      const res = await apiClient.get(`/notifications${q}`);
      setItems(res.data.items);
      setUnreadCount(res.data.unread_count);
    } catch {
      addToast("Failed to load notifications.", "error");
    }
  };

  useEffect(() => {
    loadData();
  }, [channelFilter]);

  const markRead = async (id) => {
    await apiClient.patch(`/notifications/${id}/read`);
    loadData();
  };

  const markAllRead = async () => {
    await apiClient.post("/notifications/mark-all-read");
    addToast("All notifications marked read.", "success");
    loadData();
  };

  const handleDispatch = async (e) => {
    e.preventDefault();
    try {
      const res = await apiClient.post("/notifications/dispatch", form);
      addToast(`Dispatched via ${res.data.channel}: ${res.data.delivery_status}`, "success");
      setShowDispatch(false);
      setForm({ ...form, title: "", message: "" });
      loadData();
    } catch {
      addToast("Failed to dispatch notification.", "error");
    }
  };

  const channelIcon = (ch) => {
    if (ch === "Email") return <Mail className="w-4 h-4 text-indigo-600" />;
    if (ch === "SMS") return <MessageSquare className="w-4 h-4 text-amber-600" />;
    return <Smartphone className="w-4 h-4 text-[#8547E8]" />;
  };

  return (
    <PageTransition className="space-y-5">
      <PageHeader
        icon={Bell}
        title="Notification & Alert Center"
        subtitle={`${unreadCount} unread alerts across Push (WebSocket), Email, and SMS channels`}
        actions={
          <>
            <button onClick={markAllRead} className="btn-lavender-soft px-4 py-2.5 rounded-full text-xs font-bold flex items-center gap-1.5 border border-[#D5BCFF]">
              <CheckCheck className="w-4 h-4" /> Mark All Read
            </button>
            <button onClick={() => setShowDispatch(true)} className="btn-violet px-4 py-2.5 rounded-full text-xs font-bold flex items-center gap-1.5">
              <Send className="w-4 h-4" /> Dispatch Alert
            </button>
          </>
        }
      />

      <div className="flex gap-2">
        {["", "Push", "Email", "SMS"].map((ch) => (
          <button
            key={ch || "all"}
            onClick={() => setChannelFilter(ch)}
            className={`px-4 py-1.5 rounded-full text-xs font-bold border transition ${
              channelFilter === ch ? "bg-[#8547E8] text-white border-[#8547E8]" : "bg-white text-[#5A467A] border-[#E9DCFF] hover:bg-[#F5F0FF]"
            }`}
          >
            {ch || "All Channels"}
          </button>
        ))}
      </div>

      <div className="space-y-3">
        {items.length === 0 ? (
          <div className="lavender-card rounded-[26px] p-8 text-center text-xs text-[#8470A6]">No notifications in this channel.</div>
        ) : (
          items.map((n) => (
            <div
              key={n.id}
              className={`lavender-card rounded-[22px] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                !n.is_read ? "border-l-4 border-l-[#8547E8] bg-white" : "opacity-80"
              }`}
            >
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-[#F5F0FF] border border-[#E9DCFF] flex items-center justify-center shrink-0">
                  {channelIcon(n.channel)}
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-extrabold text-[#251044]">{n.title}</span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#E9DCFF] text-[#5424A8] font-bold">{n.category}</span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#F5F0FF] text-[#5A467A] font-semibold border border-[#E9DCFF]">{n.delivery_status}</span>
                  </div>
                  <p className="text-xs text-[#5A467A] mt-1">{n.message}</p>
                  <p className="text-[10px] text-[#8470A6] mt-1">{formatDateTime(n.created_at)}</p>
                </div>
              </div>
              {!n.is_read && (
                <button onClick={() => markRead(n.id)} className="px-3.5 py-1.5 rounded-full bg-[#E9DCFF] hover:bg-[#D5BCFF] text-xs font-bold text-[#5424A8] shrink-0">
                  Mark Read
                </button>
              )}
            </div>
          ))
        )}
      </div>

      {showDispatch && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#251044]/40 backdrop-blur-sm">
          <div className="bg-white rounded-[28px] max-w-md w-full p-6 border border-[#E9DCFF] shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-extrabold text-[#251044]">Dispatch Multi-Channel Alert</h3>
              <button onClick={() => setShowDispatch(false)}><X className="w-5 h-5 text-[#8470A6]" /></button>
            </div>
            <form onSubmit={handleDispatch} className="space-y-3 text-xs">
              <div>
                <label className="font-bold block mb-1">Alert Title</label>
                <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Route Delay Advisory on NH-48" className="w-full p-2.5 rounded-xl border border-[#E9DCFF]" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold block mb-1">Category</label>
                  <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="w-full p-2.5 rounded-xl border border-[#E9DCFF]">
                    <option>Maintenance Alert</option>
                    <option>Delivery Notification</option>
                    <option>Driver Assignment</option>
                    <option>Shipment Update</option>
                    <option>Route Change</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold block mb-1">Channel</label>
                  <select value={form.channel} onChange={(e) => setForm({ ...form, channel: e.target.value })} className="w-full p-2.5 rounded-xl border border-[#E9DCFF]">
                    <option>Push</option>
                    <option>Email</option>
                    <option>SMS</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="font-bold block mb-1">Message</label>
                <textarea required rows={3} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} className="w-full p-2.5 rounded-xl border border-[#E9DCFF]" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowDispatch(false)} className="px-4 py-2 rounded-xl font-semibold text-[#5A467A]">Cancel</button>
                <button type="submit" className="btn-violet px-5 py-2 rounded-full font-bold">Send Alert</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </PageTransition>
  );
}
