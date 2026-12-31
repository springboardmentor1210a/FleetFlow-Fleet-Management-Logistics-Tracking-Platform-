
import { useEffect, useMemo, useState } from "react";
import * as XLSX from "xlsx";
import { API } from "./config";

const REPORTS = [
  { id: "vehicles", label: "Fleet Report", endpoint: "/vehicles" },
  { id: "drivers", label: "Driver Report", endpoint: "/drivers" },
  { id: "shipments", label: "Shipment Report", endpoint: "/shipments" },
  { id: "trips", label: "Delivery Report", endpoint: "/trips" },
  { id: "maintenance", label: "Maintenance Report", endpoint: "/maintenance" },
  { id: "fuel", label: "Fuel Report", endpoint: "/fuel" },
  { id: "inspections", label: "Vehicle Inspection Report", endpoint: "/vehicle-inspections" },
  { id: "inspection_summary", label: "Inspection Summary", derived: true },
  { id: "vehicle_health", label: "Vehicle Maintenance & Inspection", derived: true }
];

function Reports({ token }) {
  const [reportType, setReportType] = useState("vehicles");
  const [reportData, setReportData] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadReports() {
    setLoading(true);
    setError("");

    const availableReports = REPORTS.filter(report => !report.derived);

    const results = await Promise.allSettled(
      availableReports.map(async report => {
        const response = await fetch(`${API}${report.endpoint}`, {
          headers: {
            Authorization: `Bearer ${token}`
          }
        });

        if (!response.ok) {
          throw new Error(`${report.label} could not be loaded`);
        }

        return [report.id, await response.json()];
      })
    );

    const loaded = {};
    const failed = [];

    results.forEach((result, index) => {
      if (result.status === "fulfilled") {
        loaded[result.value[0]] = result.value[1];
      } else {
        failed.push(availableReports[index].label);
      }
    });

    const vehicles = loaded.vehicles || [];
    const maintenanceRecords = loaded.maintenance || [];
    const inspectionRecords = loaded.inspections || [];

    const now = new Date();
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const sevenDaysLater = new Date(today);
    sevenDaysLater.setDate(sevenDaysLater.getDate() + 7);

    const overdueInspections = inspectionRecords.filter(record => {
      if (!record.next_due_date) return false;

      const due = new Date(record.next_due_date);
      due.setHours(0, 0, 0, 0);

      return due < today;
    });

    const dueSoonInspections = inspectionRecords.filter(record => {
      if (!record.next_due_date) return false;

      const due = new Date(record.next_due_date);
      due.setHours(0, 0, 0, 0);

      return due >= today && due <= sevenDaysLater;
    });

    loaded.inspection_summary = [{
      total_inspections: inspectionRecords.length,
      passed: inspectionRecords.filter(r => r.result === "Passed").length,
      failed: inspectionRecords.filter(r => r.result === "Failed").length,
      pending: inspectionRecords.filter(r => r.result === "Pending").length,
      overdue: overdueInspections.length,
      due_within_7_days: dueSoonInspections.length
    }];

    loaded.vehicle_health = vehicles.map(vehicle => {
      const records = maintenanceRecords.filter(
        item => item.vehicle_id === vehicle.id
      );

      const completed = records.filter(
        item => item.status === "Completed"
      );

      const scheduled = records.filter(
        item => item.status === "Scheduled"
      );

      const inProgress = records.filter(
        item => item.status === "In Progress"
      );

      const overdue = scheduled.filter(
        item => new Date(item.scheduled_date) < now
      );

      const futureScheduled = scheduled
        .filter(item => new Date(item.scheduled_date) >= now)
        .sort(
          (a, b) =>
            new Date(a.scheduled_date) - new Date(b.scheduled_date)
        );

      const lastCompleted = completed
        .filter(item => item.completed_date)
        .sort(
          (a, b) =>
            new Date(b.completed_date) - new Date(a.completed_date)
        )[0];

      const vehicleInspections = inspectionRecords.filter(
        item => item.vehicle_id === vehicle.id
      );

      const vehicleOverdueInspections = vehicleInspections.filter(item => {
        if (!item.next_due_date) return false;

        const due = new Date(item.next_due_date);
        due.setHours(0, 0, 0, 0);

        return due < today;
      });

      const vehicleDueSoonInspections = vehicleInspections.filter(item => {
        if (!item.next_due_date) return false;

        const due = new Date(item.next_due_date);
        due.setHours(0, 0, 0, 0);

        return due >= today && due <= sevenDaysLater;
      });

      return {
        vehicle_id: vehicle.id,
        registration_number: vehicle.registration_number,
        vehicle_type: vehicle.vehicle_type,
        vehicle_status: vehicle.status,
        total_maintenance_records: records.length,
        completed_count: completed.length,
        scheduled_count: scheduled.length,
        in_progress_count: inProgress.length,
        overdue_maintenance_count: overdue.length,
        total_maintenance_cost: records.reduce(
          (sum, item) => sum + Number(item.cost || 0),
          0
        ),
        last_completed_maintenance: lastCompleted?.completed_date || "-",
        next_scheduled_maintenance:
          futureScheduled[0]?.scheduled_date || "-",
        total_inspections: vehicleInspections.length,
        passed_inspections: vehicleInspections.filter(
          item => item.result === "Passed"
        ).length,
        failed_inspections: vehicleInspections.filter(
          item => item.result === "Failed"
        ).length,
        pending_inspections: vehicleInspections.filter(
          item => item.result === "Pending"
        ).length,
        overdue_inspections: vehicleOverdueInspections.length,
        inspections_due_within_7_days: vehicleDueSoonInspections.length
      };
    });

    setReportData(loaded);

    if (failed.length) {
      setError(`Could not load: ${failed.join(", ")}`);
    }

    setLoading(false);
  }

  useEffect(() => {
    loadReports();
  }, [token]);

  const selectedReport = REPORTS.find(item => item.id === reportType);

  const rows = useMemo(() => {
    const data = reportData[reportType];
    return Array.isArray(data) ? data : [];
  }, [reportData, reportType]);

  const columns = useMemo(() => {
    if (!rows.length) return [];

    return Object.keys(rows[0]).filter(
      key => !["current_latitude", "current_longitude"].includes(key)
    );
  }, [rows]);

  function formatValue(value) {
    if (value === null || value === undefined) return "-";
    if (typeof value === "object") return JSON.stringify(value);
    return String(value);
  }

  function escapeCSV(value) {
    const text = formatValue(value);
    return `"${text.replace(/"/g, '""')}"`;
  }

  function exportExcel() {
    if (!rows.length) {
      alert("No report data available to export.");
      return;
    }

    try {
      const excelRows = rows.map(row => {
        const formattedRow = {};

        columns.forEach(column => {
          formattedRow[column.replace(/_/g, " ")] =
            formatValue(row[column]);
        });

        return formattedRow;
      });

      const worksheet = XLSX.utils.json_to_sheet(excelRows);

      worksheet["!cols"] = columns.map(column => ({
        wch: Math.min(Math.max(column.length + 5, 15), 35)
      }));

      const workbook = XLSX.utils.book_new();

      XLSX.utils.book_append_sheet(
        workbook,
        worksheet,
        selectedReport.label.slice(0, 31)
      );

      XLSX.writeFile(workbook, `${reportType}-report.xlsx`);
    } catch (err) {
      console.error("Excel export failed:", err);
      alert("Unable to generate Excel report.");
    }
  }

  function exportCSV() {
    if (!rows.length) {
      alert("No report data available to export.");
      return;
    }

    const csv = [
      columns.map(escapeCSV).join(","),
      ...rows.map(row =>
        columns.map(column => escapeCSV(row[column])).join(",")
      )
    ].join("\n");

    const blob = new Blob(["\uFEFF" + csv], {
      type: "text/csv;charset=utf-8;"
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = `${reportType}-report.csv`;
    link.click();

    URL.revokeObjectURL(url);
  }

  function escapeHTML(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function exportPDF() {
    if (!rows.length) {
      alert("No report data available to export.");
      return;
    }

    const tableHeaders = columns
      .map(column => `<th>${escapeHTML(column.replace(/_/g, " "))}</th>`)
      .join("");

    const tableRows = rows.map(row =>
      `<tr>${columns.map(column =>
        `<td>${escapeHTML(formatValue(row[column]))}</td>`
      ).join("")}</tr>`
    ).join("");

    const printWindow = window.open("", "_blank");

    if (!printWindow) {
      alert("Allow pop-ups to export the PDF report.");
      return;
    }

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>${escapeHTML(selectedReport.label)}</title>
        <style>
          body {
            font-family: Arial, sans-serif;
            padding: 24px;
            color: #222;
          }
          h1 { margin-bottom: 6px; }
          p { color: #666; margin-bottom: 20px; }
          table {
            width: 100%;
            border-collapse: collapse;
            font-size: 11px;
          }
          th, td {
            border: 1px solid #ccc;
            padding: 8px;
            text-align: left;
            overflow-wrap: anywhere;
          }
          th { background: #e8f5ee; }
          tr { page-break-inside: avoid; }
          @media print {
            body { padding: 0; }
          }
        </style>
      </head>
      <body>
        <h1>FleetFlow - ${escapeHTML(selectedReport.label)}</h1>
        <p>Generated: ${escapeHTML(new Date().toLocaleString())}</p>
        <table>
          <thead><tr>${tableHeaders}</tr></thead>
          <tbody>${tableRows}</tbody>
        </table>
        <script>
          window.onload = () => window.print();
        </script>
      </body>
      </html>
    `);

    printWindow.document.close();
  }

  const inspectionSummary = reportData.inspection_summary?.[0];

  return (
    <div className="reports-page">
      <div className="welcome-row">
        <div>
          <span className="eyebrow">REPORTING & ANALYSIS</span>
          <h1>Reports & Exports</h1>
          <p>Generate and export FleetFlow operational reports.</p>
        </div>

        <button className="secondary-btn" onClick={loadReports}>
          Refresh
        </button>
      </div>

      {error && <div className="alert error">{error}</div>}

      {inspectionSummary && (
        <div className="stats-grid inspection-stats-grid">
          <div className="stat-card">
            <span className="eyebrow">TOTAL INSPECTIONS</span>
            <h2>{inspectionSummary.total_inspections}</h2>
          </div>

          <div className="stat-card">
            <span className="eyebrow">PASSED</span>
            <h2>{inspectionSummary.passed}</h2>
          </div>

          <div className="stat-card">
            <span className="eyebrow">FAILED</span>
            <h2>{inspectionSummary.failed}</h2>
          </div>

          <div className="stat-card">
            <span className="eyebrow">PENDING</span>
            <h2>{inspectionSummary.pending}</h2>
          </div>

          <div className="stat-card">
            <span className="eyebrow">OVERDUE</span>
            <h2>{inspectionSummary.overdue}</h2>
          </div>

          <div className="stat-card">
            <span className="eyebrow">DUE WITHIN 7 DAYS</span>
            <h2>{inspectionSummary.due_within_7_days}</h2>
          </div>
        </div>
      )}

      <div className="panel">
        <h2>Select Report</h2>

        <div className="report-options">
          {REPORTS.map(report => (
            <button
              key={report.id}
              className={
                reportType === report.id
                  ? "primary-btn"
                  : "secondary-btn"
              }
              onClick={() => setReportType(report.id)}
            >
              {report.label}
            </button>
          ))}
        </div>
      </div>

      <div className="stats-grid report-summary-grid">
        <div className="stat-card">
          <span className="eyebrow">REPORT TYPE</span>
          <h2>{selectedReport.label}</h2>
        </div>

        <div className="stat-card">
          <span className="eyebrow">TOTAL RECORDS</span>
          <h2>{rows.length}</h2>
        </div>

        <div className="stat-card">
          <span className="eyebrow">REPORT STATUS</span>
          <h2>{loading ? "Loading" : error ? "Partial Data" : "Ready"}</h2>
        </div>
      </div>

      <div className="panel">
        <div className="welcome-row">
          <div>
            <h2>{selectedReport.label}</h2>
            <p>Records retrieved from the FleetFlow database.</p>
          </div>

          <div className="report-options">
            <button
              className="secondary-btn"
              onClick={exportCSV}
              disabled={loading || !rows.length}
            >
              Export CSV
            </button>

            <button
              className="secondary-btn"
              onClick={exportExcel}
              disabled={loading || !rows.length}
            >
              Export Excel (.xlsx)
            </button>

            <button
              className="primary-btn"
              onClick={exportPDF}
              disabled={loading || !rows.length}
            >
              Export PDF
            </button>
          </div>
        </div>

        {loading ? (
          <p>Loading report data...</p>
        ) : rows.length === 0 ? (
          <p>No records available for this report.</p>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table className="data-table">
              <thead>
                <tr>
                  {columns.map(column => (
                    <th key={column}>
                      {column.replace(/_/g, " ")}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {rows.map((row, index) => (
                  <tr key={row.id ?? index}>
                    {columns.map(column => (
                      <td key={column}>
                        {formatValue(row[column])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export default Reports;
