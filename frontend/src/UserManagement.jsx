
import { useCallback, useEffect, useMemo, useState } from "react";
import { API } from "./config";

function UserManagement({ token, currentUser }) {
    const [users, setUsers] = useState([]);

    const [form, setForm] = useState({
        username: "",
        email: "",
        password: "",
        role: "Fleet Manager"
    });

    const [search, setSearch] = useState("");
    const [roleFilter, setRoleFilter] = useState("All");
    const [approvalFilter, setApprovalFilter] = useState("All");

    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");

    const [listLoading, setListLoading] = useState(true);
    const [creating, setCreating] = useState(false);
    const [busyAction, setBusyAction] = useState(null);

    const currentUserId = Number(currentUser?.id);

    const request = useCallback(async (path, options = {}) => {
        const response = await fetch(`${API}${path}`, {
            ...options,
            headers: {
                ...(options.body
                    ? { "Content-Type": "application/json" }
                    : {}),
                Authorization: `Bearer ${token}`,
                ...options.headers
            }
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
            const message =
                typeof data.detail === "string"
                    ? data.detail
                    : JSON.stringify(data.detail ?? "Request failed");

            throw new Error(message);
        }

        return data;
    }, [token]);

    const loadUsers = useCallback(async () => {
        setListLoading(true);
        setError("");

        try {
            const data = await request("/users");

            if (!Array.isArray(data)) {
                throw new Error("Invalid user list received from server.");
            }

            setUsers(data);
            return data;
        } catch (err) {
            setError(err.message);
            throw err;
        } finally {
            setListLoading(false);
        }
    }, [request]);

    useEffect(() => {
        if (token) {
            loadUsers().catch(() => {});
        }
    }, [token, loadUsers]);

    const pendingUsers = users.filter(
        user =>
            !user.is_approved &&
            ["Administrator", "Driver"].includes(user.role)
    );

    const approvedUsers = users.filter(user => user.is_approved);

    const filteredUsers = useMemo(() => {
        return users.filter(user => {
            const searchValue = search.trim().toLowerCase();

            const matchesSearch =
                !searchValue ||
                user.username?.toLowerCase().includes(searchValue) ||
                user.email?.toLowerCase().includes(searchValue) ||
                String(user.id).includes(searchValue);

            const matchesRole =
                roleFilter === "All" || user.role === roleFilter;

            const isPending =
                !user.is_approved &&
                ["Administrator", "Driver"].includes(user.role);

            const matchesApproval =
                approvalFilter === "All" ||
                (approvalFilter === "Pending" && isPending) ||
                (approvalFilter === "Approved" && user.is_approved) ||
                (approvalFilter === "Not Required" &&
                    !isPending &&
                    !user.is_approved);

            return matchesSearch && matchesRole && matchesApproval;
        });
    }, [users, search, roleFilter, approvalFilter]);

    function clearMessages() {
        setError("");
        setNotice("");
    }

    async function createUser(e) {
        e.preventDefault();
        clearMessages();
        setCreating(true);

        try {
            await request("/users", {
                method: "POST",
                body: JSON.stringify({
                    ...form,
                    username: form.username.trim(),
                    email: form.email.trim().toLowerCase()
                })
            });

            setForm({
                username: "",
                email: "",
                password: "",
                role: "Fleet Manager"
            });

            setNotice("User created successfully.");
            await loadUsers();
        } catch (err) {
            setError(err.message);
        } finally {
            setCreating(false);
        }
    }

    async function updateRole(userId, role) {
        const target = users.find(user => user.id === userId);

        if (!target || target.role === role) return;

        if (
            !window.confirm(
                `Change ${target.username}'s role from ${target.role} to ${role}? Their existing sessions will be invalidated.`
            )
        ) {
            return;
        }

        clearMessages();
        setBusyAction(`role-${userId}`);

        try {
            await request(`/users/${userId}/role`, {
                method: "PATCH",
                body: JSON.stringify({ role })
            });

            setNotice("User role updated successfully.");
            await loadUsers();
        } catch (err) {
            setError(err.message);
        } finally {
            setBusyAction(null);
        }
    }

    async function approveUser(userId) {
        clearMessages();
        setBusyAction(`approve-${userId}`);

        try {
            const data = await request(`/users/${userId}/approve`, {
                method: "PATCH"
            });

            setNotice(data.message || "User approved successfully.");
            await loadUsers();
        } catch (err) {
            setError(err.message);
        } finally {
            setBusyAction(null);
        }
    }

    async function rejectUser(userId) {
        const target = users.find(user => user.id === userId);

        if (!target) return;

        if (
            !window.confirm(
                `Reject and permanently delete the pending registration for "${target.username}"?`
            )
        ) {
            return;
        }

        clearMessages();
        setBusyAction(`reject-${userId}`);

        try {
            const data = await request(`/users/${userId}/reject`, {
                method: "DELETE"
            });

            setNotice(data.message || "Registration rejected successfully.");
            await loadUsers();
        } catch (err) {
            setError(err.message);
        } finally {
            setBusyAction(null);
        }
    }

    async function viewLicense(userId) {
        clearMessages();

        const newWindow = window.open("", "_blank");

        setBusyAction(`license-${userId}`);

        try {
            const response = await fetch(
                `${API}/users/${userId}/license-document`,
                {
                    headers: {
                        Authorization: `Bearer ${token}`
                    }
                }
            );

            if (!response.ok) {
                const data = await response.json().catch(() => ({}));

                throw new Error(
                    data.detail || "Unable to open licence document."
                );
            }

            const blob = await response.blob();
            const fileUrl = URL.createObjectURL(blob);

            if (newWindow) {
                newWindow.location.href = fileUrl;
            } else {
                const link = document.createElement("a");
                link.href = fileUrl;
                link.download = `driver-license-${userId}`;
                link.click();
            }

            setTimeout(() => URL.revokeObjectURL(fileUrl), 60000);
        } catch (err) {
            if (newWindow) newWindow.close();
            setError(err.message);
        } finally {
            setBusyAction(null);
        }
    }

    async function deleteUser(user) {
        if (Number(user.id) === currentUserId) {
            setError("You cannot delete your own account.");
            return;
        }

        if (
            !window.confirm(
                `Delete user "${user.username}"? This action cannot be undone.`
            )
        ) {
            return;
        }

        clearMessages();
        setBusyAction(`delete-${user.id}`);

        try {
            await request(`/users/${user.id}`, {
                method: "DELETE"
            });

            setNotice("User deleted successfully.");
            await loadUsers();
        } catch (err) {
            setError(err.message);
        } finally {
            setBusyAction(null);
        }
    }

    function isBusy(userId) {
        return busyAction?.endsWith(`-${userId}`);
    }

    function getApprovalStatus(user) {
        if (user.is_approved) return "Approved";

        if (["Administrator", "Driver"].includes(user.role)) {
            return "Pending";
        }

        return "Not Required";
    }

    return (
        <div className="user-management">

            <div className="welcome-row">
                <div>
                    <span className="eyebrow">ADMINISTRATION</span>
                    <h1>User Management</h1>
                    <p>
                        Manage FleetFlow accounts, access permissions
                        and registration approvals.
                    </p>
                </div>
            </div>

            {error && (
                <div className="alert error" role="alert">
                    {error}
                </div>
            )}

            {notice && (
                <div className="alert success" role="status">
                    {notice}
                </div>
            )}

            <div className="grid stats-grid">
                <div className="stat-card">
                    <div className="stat-top">Total Accounts</div>
                    <h2>{users.length}</h2>
                </div>

                <div className="stat-card">
                    <div className="stat-top">Approved Accounts</div>
                    <h2>{approvedUsers.length}</h2>
                </div>

                <div className="stat-card">
                    <div className="stat-top">Pending Approvals</div>
                    <h2>{pendingUsers.length}</h2>
                </div>
            </div>

            <div className="form-panel">
                <div className="form-heading">
                    <h2>Create User</h2>
                    <p>Add a new account to FleetFlow.</p>
                </div>

                <form onSubmit={createUser}>
                    <div className="form-grid">

                        <div className="form-group">
                            <label htmlFor="user-username">Username</label>
                            <input
                                id="user-username"
                                required
                                minLength={3}
                                maxLength={50}
                                value={form.username}
                                onChange={e =>
                                    setForm({
                                        ...form,
                                        username: e.target.value
                                    })
                                }
                                placeholder="Enter username"
                            />
                        </div>

                        <div className="form-group">
                            <label htmlFor="user-email">Email</label>
                            <input
                                id="user-email"
                                required
                                type="email"
                                maxLength={100}
                                value={form.email}
                                onChange={e =>
                                    setForm({
                                        ...form,
                                        email: e.target.value
                                    })
                                }
                                placeholder="Enter email"
                            />
                        </div>

                        <div className="form-group">
                            <label htmlFor="user-password">Initial Password</label>
                            <input
                                id="user-password"
                                required
                                type="password"
                                minLength={8}
                                value={form.password}
                                onChange={e =>
                                    setForm({
                                        ...form,
                                        password: e.target.value
                                    })
                                }
                                placeholder="Minimum 8 characters"
                            />
                        </div>

                        <div className="form-group">
                            <label htmlFor="user-role">Role</label>
                            <select
                                id="user-role"
                                value={form.role}
                                onChange={e =>
                                    setForm({
                                        ...form,
                                        role: e.target.value
                                    })
                                }
                            >
                                <option>Fleet Manager</option>
                                <option>Dispatcher</option>
                                <option>Driver</option>
                                <option>Administrator</option>
                            </select>
                        </div>

                    </div>

                    <button
                        className="primary-btn"
                        type="submit"
                        disabled={creating}
                    >
                        {creating ? "Creating..." : "Create User"}
                    </button>
                </form>
            </div>

            <div className="panel table-panel">

                <div className="panel-heading">
                    <div>
                        <h2>Registered Users</h2>
                        <p>Search, filter and manage FleetFlow accounts.</p>
                    </div>

                    <button
                        className="secondary-btn"
                        onClick={() => loadUsers().catch(() => {})}
                        disabled={listLoading}
                    >
                        {listLoading ? "Refreshing..." : "Refresh"}
                    </button>
                </div>

                <div className="form-grid user-filter-grid">

                    <div className="form-group">
                        <label htmlFor="user-search">Search Users</label>
                        <input
                            id="user-search"
                            value={search}
                            onChange={e => setSearch(e.target.value)}
                            placeholder="Search username, email or ID"
                        />
                    </div>

                    <div className="form-group">
                        <label htmlFor="role-filter">Filter by Role</label>
                        <select
                            id="role-filter"
                            value={roleFilter}
                            onChange={e => setRoleFilter(e.target.value)}
                        >
                            <option value="All">All Roles</option>
                            <option>Administrator</option>
                            <option>Fleet Manager</option>
                            <option>Dispatcher</option>
                            <option>Driver</option>
                        </select>
                    </div>

                    <div className="form-group">
                        <label htmlFor="approval-filter">
                            Filter by Approval
                        </label>
                        <select
                            id="approval-filter"
                            value={approvalFilter}
                            onChange={e =>
                                setApprovalFilter(e.target.value)
                            }
                        >
                            <option value="All">All Accounts</option>
                            <option value="Approved">Approved</option>
                            <option value="Pending">Pending</option>
                            <option value="Not Required">Not Required</option>
                        </select>
                    </div>

                </div>

                <div className="table-wrapper">
                    <table>
                        <thead>
                            <tr>
                                <th>ID</th>
                                <th>Username</th>
                                <th>Email</th>
                                <th>Role</th>
                                <th>Approval</th>
                                <th>Actions</th>
                            </tr>
                        </thead>

                        <tbody>
                            {listLoading && users.length === 0 ? (
                                <tr>
                                    <td colSpan="6">Loading users...</td>
                                </tr>
                            ) : filteredUsers.map(user => {
                                const isCurrentUser =
                                    Number(user.id) === currentUserId;

                                const pending =
                                    getApprovalStatus(user) === "Pending";

                                return (
                                    <tr key={user.id}>
                                        <td>{user.id}</td>

                                        <td>
                                            {user.username}
                                            {isCurrentUser && " (You)"}
                                        </td>

                                        <td>{user.email}</td>

                                        <td>
                                            <select
                                                value={user.role}
                                                disabled={
                                                    isCurrentUser ||
                                                    isBusy(user.id)
                                                }
                                                onChange={e =>
                                                    updateRole(
                                                        user.id,
                                                        e.target.value
                                                    )
                                                }
                                            >
                                                <option>Administrator</option>
                                                <option>Fleet Manager</option>
                                                <option>Dispatcher</option>
                                                <option>Driver</option>
                                            </select>
                                        </td>

                                        <td>
                                            <div className="user-actions">
                                                <span>
                                                    {getApprovalStatus(user)}
                                                </span>

                                                {pending && (
                                                    <>
                                                        {user.role === "Driver" && (
                                                            <button
                                                                className="secondary-btn"
                                                                disabled={isBusy(user.id)}
                                                                onClick={() =>
                                                                    viewLicense(user.id)
                                                                }
                                                            >
                                                                View Licence
                                                            </button>
                                                        )}

                                                        <button
                                                            className="primary-btn"
                                                            disabled={isBusy(user.id)}
                                                            onClick={() =>
                                                                approveUser(user.id)
                                                            }
                                                        >
                                                            Approve
                                                        </button>

                                                        <button
                                                            className="danger-btn"
                                                            disabled={isBusy(user.id)}
                                                            onClick={() =>
                                                                rejectUser(user.id)
                                                            }
                                                        >
                                                            Reject
                                                        </button>
                                                    </>
                                                )}
                                            </div>
                                        </td>

                                        <td>
                                            <div className="user-actions">
                                                <button
                                                    className="danger-btn"
                                                    disabled={
                                                        isCurrentUser ||
                                                        isBusy(user.id)
                                                    }
                                                    onClick={() =>
                                                        deleteUser(user)
                                                    }
                                                >
                                                    Delete
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}

                            {!listLoading && filteredUsers.length === 0 && (
                                <tr>
                                    <td colSpan="6">
                                        No users match the selected filters.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>

                <p className="table-footer">
                    Showing {filteredUsers.length} of {users.length} users
                </p>

            </div>
        </div>
    );
}

export default UserManagement;
