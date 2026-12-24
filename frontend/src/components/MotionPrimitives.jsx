import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";

export function PageTransition({ children, className = "" }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function AnimatedCounter({ value = 0, decimals = 0, suffix = "", prefix = "" }) {
  const numeric = Number(value) || 0;
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    let frame;
    const duration = 650;
    const start = performance.now();
    const step = (now) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(numeric * eased);
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [numeric]);

  const formatted =
    decimals > 0
      ? display.toFixed(decimals)
      : Math.round(display).toLocaleString("en-IN");

  return (
    <span>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}

export function GlossyIcon3D({ icon: Icon, tone = "violet", size = "md" }) {
  const tones = {
    violet: "from-[#A879F5] via-[#8547E8] to-[#5424A8] text-white shadow-[0_10px_20px_-6px_rgba(133,71,232,0.5)]",
    amber: "from-[#FBBF24] via-[#F59E0B] to-[#D97706] text-white shadow-[0_10px_20px_-6px_rgba(245,158,11,0.45)]",
    emerald: "from-[#34D399] via-[#10B981] to-[#059669] text-white shadow-[0_10px_20px_-6px_rgba(16,185,129,0.45)]",
    soft: "from-[#F5F0FF] via-[#E9DCFF] to-[#D5BCFF] text-[#5424A8] shadow-[0_8px_18px_-6px_rgba(133,71,232,0.28)]",
  };
  const dims = size === "lg" ? "w-12 h-12 rounded-2xl" : "w-10 h-10 rounded-2xl";
  const iconDim = size === "lg" ? "w-6 h-6" : "w-5 h-5";

  return (
    <div
      className={`${dims} bg-gradient-to-br ${tones[tone] || tones.violet} flex items-center justify-center relative overflow-hidden shrink-0`}
    >
      <div className="absolute -top-2 -left-2 w-6 h-6 rounded-full bg-white/30 blur-[1px]" />
      <Icon className={`${iconDim} relative z-10`} />
    </div>
  );
}

export function HoverCard({ children, className = "", onClick }) {
  return (
    <motion.div
      whileHover={{ y: -3, transition: { duration: 0.2 } }}
      onClick={onClick}
      className={`lavender-card ${className}`}
    >
      {children}
    </motion.div>
  );
}
