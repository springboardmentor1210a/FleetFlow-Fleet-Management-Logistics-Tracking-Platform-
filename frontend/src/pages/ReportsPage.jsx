import React, { useEffect, useState } from "react";
import { Download, FileSpreadsheet, FileText } from "lucide-react";
import apiClient from "../api/client";
import { useToast } from "../context/ToastContext";
import PageHeader from "../components/PageHeader";
import { HoverCard, PageTransition } from "../components/MotionPrimitives";

const REPORT_CARDS = [
  { id: "fleet_utilization", label: "Fleet Utilization Report" },
  { id: "fuel_consumption", label: "Fuel Consumption Report" },
  { id: "driver_performance", label: "Driver Performance Report" },
  { id: "delivery_performance", label: "Delivery Performance Report" },
  { id: "maintenance", label: "Maintenance Report" },
];

export default function ReportsPage() {
  const { addToast } = useToast();
  const [selected, setSelected] = useState("fleet_utilization");
  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(false);

  const loadPreview = async (type) => {
    setLoading(true);
    try {
      const res = await apiClient.get(`/reports/preview/${type}`);
      setPreview(res.data);
    } catch {
      addToast("Failed to load report preview.", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPreview(selected);
  }, [selected]);

  const downloadFile = async (format) => {
    try {
      const ext = format === "pdf" ? "pdf" : "xlsx";
      const res = await apiClient.get(`/reports/export/${selected}/${format}`, {
        responseType: "blob",
      });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", `fleetflow_${selected}.${ext}`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      addToast(`Exported ${selected}.${ext}`, "success");
    } catch {
      addToast(`Failed to export ${format.toUpperCase()} report.`, "error");
    }
  };

  return (
    <PageTransition className="space-y-5">
      <PageHeader
        icon={FileSpreadsheet}
        title="Operational Reports & Export"
        subtitle="Preview live datasets and export formatted PDF or Excel (.xlsx) reports"
        actions={
          <>
            <button onClick={() => downloadFile("pdf")} className="btn-lavender-soft px-4 py-2.5 rounded-full text-xs font-bold flex items-center gap-1.5 border border-[#D5BCFF]">
              <FileText className="w-4 h-4" /> Export PDF
            </button>
            <button onClick={() => downloadFile("excel")} className="btn-violet px-4 py-2.5 rounded-full text-xs font-bold flex items-center gap-1.5">
              <Download className="w-4 h-4" /> Export Excel (.xlsx)
            </button>
          </>
        }
      />

      <div className="flex flex-wrap gap-2">
        {REPORT_CARDS.map((r) => (
          <button
            key={r.id}
            onClick={() => setSelected(r.id)}
            className={`px-4 py-2 rounded-full text-xs font-bold border transition ${
              selected === r.id
                ? "bg-[#8547E8] text-white border-[#8547E8] shadow-sm"
                : "bg-white text-[#5A467A] border-[#E9DCFF] hover:bg-[#F5F0FF]"
            }`}
          >
            {r.label}
          </button>
        ))}
      </div>

      {preview && (
        <div className="space-y-4">
          <div className="grid sm:grid-cols-3 gap-4">
            {Object.entries(preview.summary || {}).map(([k, v]) => (
              <HoverCard key={k} className="rounded-[22px] p-4">
                <p className="text-xs text-[#5A467A] font-semibold">{k}</p>
                <p className="text-2xl font-extrabold text-[#251044] mt-1">{v}</p>
              </HoverCard>
            ))}
          </div>

          <div className="lavender-card rounded-[26px] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F5F0FF] border-b border-[#E9DCFF] text-[#5A467A] uppercase">
                  <tr>
                    {preview.headers.map((h) => (
                      <th key={h} className="py-3.5 px-4">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F5F0FF]">
                  {loading ? (
                    <tr><td colSpan={preview.headers.length} className="py-8 text-center text-[#8470A6]">Generating preview...</td></tr>
                  ) : (
                    preview.rows.map((row, i) => (
                      <tr key={i} className="hover:bg-[#F5F0FF]/60 transition">
                        {row.map((cell, j) => (
                          <td key={j} className="py-3 px-4 font-semibold text-[#251044]">{cell}</td>
                        ))}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </PageTransition>
  );
}
