import React, { useEffect, useState } from "react";
import { Shield } from "lucide-react";
import apiClient from "../api/client";
import { useToast } from "../context/ToastContext";
import StatusBadge from "../components/StatusBadge";
import PageHeader from "../components/PageHeader";
import { PageTransition } from "../components/MotionPrimitives";

const ROLES = ["Administrator", "Fleet Manager", "Dispatcher", "Driver"];

export default function UsersPage() {
  const { addToast } = useToast();
  const [users, setUsers] = useState([]);

  const loadUsers = async () => {
    try {
      const res = await apiClient.get("/users?page_size=50");
      setUsers(res.data.items);
    } catch {
      addToast("Failed to load user directory.", "error");
    }
  };

  useEffect(() => {
    loadUsers();
  }, []);

  const updateRole = async (id, role) => {
    try {
      await apiClient.patch(`/users/${id}`, { role });
      addToast("User role updated.", "success");
      loadUsers();
    } catch (err) {
      addToast(err.response?.data?.detail || "Update failed.", "error");
    }
  };

  const toggleActive = async (u) => {
    try {
      await apiClient.patch(`/users/${u.id}`, { is_active: !u.is_active });
      addToast(`User ${!u.is_active ? "activated" : "deactivated"}.`, "info");
      loadUsers();
    } catch (err) {
      addToast(err.response?.data?.detail || "Status change failed.", "error");
    }
  };

  return (
    <PageTransition className="space-y-5">
      <PageHeader
        icon={Shield}
        title="User & RBAC Management"
        subtitle="Manage platform users, role permissions, and active account status"
      />

      <div className="lavender-card rounded-[26px] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F5F0FF] border-b border-[#E9DCFF] text-[#5A467A] uppercase">
              <tr>
                <th className="py-3.5 px-4">User</th>
                <th className="py-3.5 px-4">Department</th>
                <th className="py-3.5 px-4">Role</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F5F0FF]">
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-[#F5F0FF]/60 transition">
                  <td className="py-3.5 px-4">
                    <p className="font-extrabold text-[#251044]">{u.full_name}</p>
                    <p className="text-[11px] text-[#8470A6]">{u.email}</p>
                  </td>
                  <td className="py-3.5 px-4">{u.department}</td>
                  <td className="py-3.5 px-4">
                    <select
                      value={u.role}
                      onChange={(e) => updateRole(u.id, e.target.value)}
                      className="px-3 py-1.5 rounded-xl bg-[#F5F0FF] border border-[#E9DCFF] font-bold text-[#251044]"
                    >
                      {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
                    </select>
                  </td>
                  <td className="py-3.5 px-4">
                    <StatusBadge status={u.is_active ? "Available" : "Cancelled"} />
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    <button
                      onClick={() => toggleActive(u)}
                      className="px-3.5 py-1.5 rounded-full bg-[#E9DCFF] hover:bg-[#D5BCFF] text-[#5424A8] font-bold"
                    >
                      {u.is_active ? "Deactivate" : "Activate"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </PageTransition>
  );
}
