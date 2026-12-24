import React from "react";

const BADGE_STYLES = {
  Available: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Delivered: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Completed: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Healthy: "bg-emerald-50 text-emerald-700 border-emerald-200",
  "Checked In": "bg-emerald-50 text-emerald-700 border-emerald-200",

  "In Transit": "bg-[#E9DCFF] text-[#5424A8] border-[#D5BCFF]",
  "On Trip": "bg-[#E9DCFF] text-[#5424A8] border-[#D5BCFF]",
  Active: "bg-[#E9DCFF] text-[#5424A8] border-[#D5BCFF]",
  Assigned: "bg-indigo-50 text-indigo-700 border-indigo-200",
  Scheduled: "bg-indigo-50 text-indigo-700 border-indigo-200",
  Created: "bg-[#F5F0FF] text-[#5A467A] border-[#D5BCFF]",

  Maintenance: "bg-amber-50 text-amber-700 border-amber-200",
  "In Progress": "bg-amber-50 text-amber-700 border-amber-200",
  Recommended: "bg-amber-50 text-amber-700 border-amber-200",
  "On Break": "bg-amber-50 text-amber-700 border-amber-200",
  Idle: "bg-[#F5F0FF] text-[#8547E8] border-[#D5BCFF]",
  "Off Duty": "bg-slate-100 text-slate-600 border-slate-200",
  "Checked Out": "bg-slate-100 text-slate-600 border-slate-200",

  Delayed: "bg-rose-50 text-rose-700 border-rose-200",
  Overdue: "bg-rose-50 text-rose-700 border-rose-200",
  Critical: "bg-rose-50 text-rose-700 border-rose-200",
  Urgent: "bg-rose-50 text-rose-700 border-rose-200",
  Cancelled: "bg-zinc-100 text-zinc-600 border-zinc-200",
};

export default function StatusBadge({ status, className = "" }) {
  const style = BADGE_STYLES[status] || "bg-[#F5F0FF] text-[#5424A8] border-[#E9DCFF]";
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${style} ${className}`}
    >
      <span className="w-1.5 h-1.5 rounded-full bg-current opacity-85" />
      {status}
    </span>
  );
}
