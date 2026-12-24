import React from "react";

export function FleetFlowLogo({ size = "md", dark = false, subtitle = "Move Smarter. Deliver Better." }) {
  const dim = size === "sm" ? "w-8 h-8 rounded-xl" : "w-10 h-10 rounded-2xl";
  return (
    <div className="flex items-center gap-2.5 select-none">
      <div
        className={`${dim} bg-gradient-to-br from-[#A879F5] via-[#8547E8] to-[#5424A8] flex items-center justify-center shadow-[0_8px_20px_-6px_rgba(133,71,232,0.55)] relative overflow-hidden shrink-0`}
      >
        <div className="absolute -top-2 -right-2 w-5 h-5 bg-white/25 rounded-full blur-[1px]" />
        {/* Stylized Winged-F Mark matching reference */}
        <svg viewBox="0 0 32 32" className="w-5 h-5 text-white relative z-10" fill="none">
          <path
            d="M6 9.5H25L22.5 14H13.5L12.5 17H20.5L18.5 21H11.2L9.2 26H5L9.5 14H6V9.5Z"
            fill="currentColor"
          />
          <path d="M18 6L26 6L24.5 8.5H16.5L18 6Z" fill="#E9DCFF" />
        </svg>
      </div>
      <div className="leading-tight">
        <span className={`text-lg font-extrabold tracking-tight ${dark ? "text-white" : "text-[#251044]"}`}>
          Fleet<span className={dark ? "text-[#D5BCFF]" : "text-[#8547E8]"}>Flow</span>
        </span>
        {subtitle && (
          <span className={`block text-[10px] font-semibold tracking-tight ${dark ? "text-[#D5BCFF]/80" : "text-[#8470A6]"}`}>
            {subtitle}
          </span>
        )}
      </div>
    </div>
  );
}

export function SidebarRoadCard({ imageSrc = "/assets/road-3d-pin.jpg" }) {
  return (
    <div className="relative rounded-2xl overflow-hidden border border-[#D5BCFF]/70 bg-gradient-to-b from-[#EFE7FF] to-[#E9DCFF] shadow-lavender">
      <div className="h-24 w-full overflow-hidden relative">
        <img
          src={imageSrc}
          alt="FleetFlow Road Corridor"
          onError={(e) => {
            e.currentTarget.style.display = "none";
          }}
          className="w-full h-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#E9DCFF] via-transparent to-transparent" />
      </div>
      <div className="px-3 pb-3 pt-1 text-center relative z-10">
        <p className="text-[11px] font-bold text-[#251044] leading-snug">
          Your Logistics Partner for a Smarter Tomorrow
        </p>
      </div>
    </div>
  );
}
