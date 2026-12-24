import React, { useEffect, useState } from "react";
import { AlertCircle, BrainCircuit, Fuel, Lightbulb, ShieldAlert, Timer } from "lucide-react";
import apiClient from "../api/client";
import StatusBadge from "../components/StatusBadge";
import PageHeader from "../components/PageHeader";
import { PageTransition } from "../components/MotionPrimitives";
import { formatINR } from "../utils/indiaCities";

export default function IntelligencePage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiClient
      .get("/intelligence/overview")
      .then((res) => setData(res.data))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <div className="h-72 rounded-[28px] bg-[#E9DCFF]/60 animate-pulse" />;
  }

  return (
    <PageTransition className="space-y-5">
      <PageHeader
        icon={BrainCircuit}
        title="AI Operational Intelligence"
        subtitle="Explainable predictive maintenance, delay risk modeling, fuel insights & dispatch recommendations"
      />

      <div className="glass-card rounded-2xl p-4 flex items-start gap-3 text-xs text-[#5A467A] border border-[#D5BCFF]">
        <AlertCircle className="w-4 h-4 text-[#8547E8] shrink-0 mt-0.5" />
        <p>{data?.disclaimer}</p>
      </div>

      {/* Smart Operational Recommendations */}
      <div className="lavender-card rounded-[28px] p-5">
        <h2 className="text-base font-extrabold text-[#251044] flex items-center gap-2 mb-3">
          <Lightbulb className="w-4 h-4 text-amber-500" /> Smart Operational Recommendations
        </h2>
        <div className="grid md:grid-cols-2 gap-3">
          {(data?.operational_recommendations || []).map((rec) => (
            <div key={rec.id} className="p-4 rounded-2xl bg-[#F5F0FF] border border-[#E9DCFF]">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] font-extrabold text-[#5424A8]">{rec.category}</span>
                <StatusBadge status={rec.impact === "Critical" ? "Critical" : "Active"} />
              </div>
              <p className="text-sm font-bold text-[#251044]">{rec.title}</p>
              <p className="text-xs text-[#5A467A] mt-1">{rec.rationale}</p>
              <p className="text-[11px] font-bold text-[#8547E8] mt-2">Action: {rec.suggested_action}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Predictive Maintenance & Delivery Delay Grid */}
      <div className="grid lg:grid-cols-2 gap-5">
        <div className="lavender-card rounded-[28px] p-5">
          <h2 className="text-base font-extrabold text-[#251044] flex items-center gap-2 mb-3">
            <ShieldAlert className="w-4 h-4 text-[#8547E8]" /> Predictive Vehicle Maintenance
          </h2>
          <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
            {(data?.predictive_maintenance || []).map((pm) => (
              <div key={pm.vehicle_id} className="p-4 rounded-2xl bg-white border border-[#E9DCFF]">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-[#251044]">
                    {pm.vehicle_code} ({pm.registration_number})
                  </span>
                  <StatusBadge status={pm.priority} />
                </div>
                <div className="flex items-center justify-between text-xs mt-2 font-semibold">
                  <span>Risk Score: <b className="text-[#5424A8]">{pm.risk_score}/100</b></span>
                  <span>Due in ~{pm.estimated_days_until_service} days ({pm.recommended_category})</span>
                </div>
                <div className="w-full h-1.5 bg-[#E9DCFF] rounded-full mt-2 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${pm.risk_score >= 70 ? "bg-rose-500" : pm.risk_score >= 45 ? "bg-amber-500" : "bg-emerald-500"}`}
                    style={{ width: `${pm.risk_score}%` }}
                  />
                </div>
                <p className="text-[11px] text-[#5A467A] mt-2 leading-relaxed">{pm.explanation}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="lavender-card rounded-[28px] p-5">
          <h2 className="text-base font-extrabold text-[#251044] flex items-center gap-2 mb-3">
            <Timer className="w-4 h-4 text-[#8547E8]" /> Delivery Delay Predictions
          </h2>
          <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
            {(data?.delay_predictions || []).map((dp) => (
              <div key={dp.shipment_id} className="p-4 rounded-2xl bg-white border border-[#E9DCFF]">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-[#251044]">
                    {dp.tracking_number} • {dp.route}
                  </span>
                  <StatusBadge status={dp.risk_level === "High" ? "Delayed" : dp.risk_level === "Moderate" ? "Recommended" : "Healthy"} />
                </div>
                <p className="text-xs font-bold text-[#5424A8] mt-1.5">
                  Delay Probability: {dp.delay_probability_pct}% (Est. Variance +{dp.estimated_delay_min} min)
                </p>
                <ul className="mt-2 space-y-1 text-[11px] text-[#5A467A] list-disc pl-4">
                  {dp.factors.map((f, i) => <li key={i}>{f}</li>)}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Fuel Efficiency Insights */}
      <div className="lavender-card rounded-[28px] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h2 className="text-base font-extrabold text-[#251044] flex items-center gap-2">
            <Fuel className="w-4 h-4 text-[#8547E8]" /> Fuel Efficiency Insights
          </h2>
          <div className="flex gap-3 text-xs font-bold">
            <span className="px-3 py-1.5 rounded-full bg-[#F5F0FF] border border-[#E9DCFF]">
              Fleet Avg: {data?.fuel_efficiency_insights?.fleet_avg_kmpl} km/L
            </span>
            <span className="px-3 py-1.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
              Est. Monthly Savings: {formatINR(data?.fuel_efficiency_insights?.estimated_monthly_savings_inr)}
            </span>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {(data?.fuel_efficiency_insights?.vehicle_insights || []).map((vi) => (
            <div key={vi.vehicle_code} className="p-3.5 rounded-2xl bg-[#F5F0FF] border border-[#E9DCFF] text-xs">
              <div className="flex justify-between font-bold text-[#251044]">
                <span>{vi.vehicle_code} ({vi.fuel_type})</span>
                <span className={vi.variance_pct < 0 ? "text-rose-600" : "text-emerald-600"}>
                  {vi.actual_kmpl} km/L ({vi.variance_pct > 0 ? `+${vi.variance_pct}` : vi.variance_pct}%)
                </span>
              </div>
              <p className="text-[11px] text-[#5A467A] mt-1.5 leading-relaxed">{vi.recommendation}</p>
            </div>
          ))}
        </div>
      </div>
    </PageTransition>
  );
}
