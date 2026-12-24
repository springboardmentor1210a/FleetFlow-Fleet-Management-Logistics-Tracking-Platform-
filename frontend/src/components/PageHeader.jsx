import React from "react";
import { GlossyIcon3D } from "./MotionPrimitives";

export default function PageHeader({ icon, title, subtitle, actions }) {
  return (
    <div className="glass-card rounded-[24px] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="flex items-center gap-3.5">
        {icon && <GlossyIcon3D icon={icon} tone="violet" size="lg" />}
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-[#251044] tracking-tight">
            {title}
          </h1>
          {subtitle && (
            <p className="text-xs text-[#5A467A] font-medium mt-0.5">{subtitle}</p>
          )}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
    </div>
  );
}
