
import { useEffect, useState } from "react";

export default function ProfileSettings({ apiRequest, user, onUserUpdated }) {
    const [profile, setProfile] = useState(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState("");
    const [error, setError] = useState("");

    const [account, setAccount] = useState({
        username: "",
        email: "",
    });

    const [driver, setDriver] = useState({
        full_name: "",
        phone: "",
    });

    const [password, setPassword] = useState({
        current_password: "",
        new_password: "",
        confirm_password: "",
    });

    async function loadProfile() {
        setLoading(true);
        setError("");

        try {
            const data = await apiRequest("/profile");
            setProfile(data);

            setAccount({
                username: data.username || "",
                email: data.email || "",
            });

            setDriver({
                full_name: data.driver_details?.full_name || "",
                phone: data.driver_details?.phone || "",
            });
        } catch (err) {
            setError(err.message || "Could not load profile.");
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        loadProfile();
    }, []);

    async function saveAccount(event) {
        event.preventDefault();
        setSaving(true);
        setMessage("");
        setError("");

        try {
            await apiRequest("/profile", {
                method: "PATCH",
                body: JSON.stringify(account),
            });

            const updated = await apiRequest("/profile");
            setProfile(updated);
            setAccount({
                username: updated.username || "",
                email: updated.email || "",
            });

            onUserUpdated?.(updated);
            setMessage("Account details updated successfully.");
        } catch (err) {
            setError(err.message || "Could not update account.");
        } finally {
            setSaving(false);
        }
    }

    async function saveDriver(event) {
        event.preventDefault();
        setSaving(true);
        setMessage("");
        setError("");

        try {
            await apiRequest("/profile/driver", {
                method: "PATCH",
                body: JSON.stringify(driver),
            });

            await loadProfile();
            setMessage("Driver details updated successfully.");
        } catch (err) {
            setError(err.message || "Could not update driver details.");
        } finally {
            setSaving(false);
        }
    }

    async function changePassword(event) {
        event.preventDefault();
        setMessage("");
        setError("");

        if (password.new_password.length < 8) {
            setError("New password must contain at least 8 characters.");
            return;
        }

        if (password.new_password !== password.confirm_password) {
            setError("New password and confirmation do not match.");
            return;
        }

        setSaving(true);

        try {
            await apiRequest("/profile/password", {
                method: "PATCH",
                body: JSON.stringify({
                    current_password: password.current_password,
                    new_password: password.new_password,
                }),
            });

            setPassword({
                current_password: "",
                new_password: "",
                confirm_password: "",
            });

            setMessage("Password changed successfully. Please log in again if your session expires.");
        } catch (err) {
            setError(err.message || "Could not change password.");
        } finally {
            setSaving(false);
        }
    }

    const inputStyle = {
        width: "100%",
        padding: "11px 12px",
        marginTop: "7px",
        borderRadius: "8px",
        border: "1px solid var(--border, #29364b)",
        background: "var(--surface, #101a2b)",
        color: "var(--text, #e8edf7)",
        boxSizing: "border-box",
        outline: "none",
    };

    const buttonStyle = {
        padding: "10px 18px",
        border: "none",
        borderRadius: "8px",
        background: "#3978e8",
        color: "#fff",
        fontWeight: 600,
        cursor: saving ? "not-allowed" : "pointer",
        opacity: saving ? 0.65 : 1,
    };

    const cardStyle = {
        padding: "22px",
        borderRadius: "12px",
        border: "1px solid var(--border, #29364b)",
        background: "var(--card, #111c2e)",
        marginBottom: "20px",
    };

    const fieldStyle = {
        display: "block",
        marginBottom: "17px",
        color: "var(--text, #e8edf7)",
        fontSize: "14px",
        fontWeight: 600,
    };

    if (loading) {
        return <div className="page-content">Loading account settings...</div>;
    }

    if (!profile) {
        return <div className="page-content">{error || "Profile unavailable."}</div>;
    }

    return (
        <div className="page-content profile-settings-page" style={{ maxWidth: "950px" }}>
            <div style={{ marginBottom: "24px" }}>
                <h2>Profile & Account Settings</h2>
                <p style={{ color: "var(--muted, #94a3b8)" }}>
                    Manage your personal information and account security.
                </p>
            </div>

            {message && (
                <div style={{ padding: "12px", marginBottom: "16px", borderRadius: "8px", background: "#123d2d", color: "#86efac" }}>
                    {message}
                </div>
            )}

            {error && (
                <div style={{ padding: "12px", marginBottom: "16px", borderRadius: "8px", background: "#4a2025", color: "#fca5a5" }}>
                    {error}
                </div>
            )}

            <section style={cardStyle}>
                <h3 style={{
                    color: "var(--text, #e8edf7)",
                    fontSize: "19px",
                    fontWeight: 700,
                    marginBottom: "16px"
                }}>
                    Account Information
                </h3>

                <div className="profile-account-meta" style={{
                    marginBottom: "18px",
                    color: "#f1f5f9"
                }}>
                    Role: <strong style={{ color: "var(--text, #e8edf7)" }}>{profile.role}</strong>
                    {" · "}
                    Approval: <strong style={{ color: "var(--text, #e8edf7)" }}>
                        {profile.is_approved ? "Approved" : "Pending"}
                    </strong>
                </div>

                <form onSubmit={saveAccount}>
                    <label style={fieldStyle}>
                        Username
                        <input
                            style={inputStyle}
                            value={account.username}
                            onChange={(e) => setAccount({ ...account, username: e.target.value })}
                            required
                        />
                    </label>

                    <label style={fieldStyle}>
                        Email
                        <input
                            type="email"
                            style={inputStyle}
                            value={account.email}
                            onChange={(e) => setAccount({ ...account, email: e.target.value })}
                            required
                        />
                    </label>

                    <button style={buttonStyle} disabled={saving}>
                        Save Account Details
                    </button>
                </form>
            </section>

            {profile.role === "Driver" && profile.driver_details && (
                <section style={cardStyle}>
                    <h3>Driver Details</h3>

                    <form onSubmit={saveDriver}>
                        <label style={fieldStyle}>
                            Registered Full Name
                            <input
                                style={{ ...inputStyle, opacity: 0.65 }}
                                value={driver.full_name}
                                disabled
                            />
                            <small style={{ color: "var(--muted, #94a3b8)" }}>
                                Contact your Fleet Manager to change your registered name.
                            </small>
                        </label>

                        <label style={fieldStyle}>
                            Phone Number
                            <input
                                style={inputStyle}
                                value={driver.phone}
                                onChange={(e) => setDriver({ ...driver, phone: e.target.value })}
                                required
                            />
                        </label>

                        <button style={buttonStyle} disabled={saving}>
                            Save Driver Details
                        </button>
                    </form>
                </section>
            )}

            <section style={cardStyle}>
                <h3 style={{ color: "var(--text, #e8edf7)" }}>
                    Change Password
                </h3>

                <form onSubmit={changePassword}>
                    <label style={fieldStyle}>
                        Current Password
                        <input
                            type="password"
                            style={inputStyle}
                            value={password.current_password}
                            onChange={(e) => setPassword({ ...password, current_password: e.target.value })}
                            required
                        />
                    </label>

                    <label style={fieldStyle}>
                        New Password
                        <input
                            type="password"
                            style={inputStyle}
                            value={password.new_password}
                            onChange={(e) => setPassword({ ...password, new_password: e.target.value })}
                            minLength={8}
                            required
                        />
                    </label>

                    <label style={fieldStyle}>
                        Confirm New Password
                        <input
                            type="password"
                            style={inputStyle}
                            value={password.confirm_password}
                            onChange={(e) => setPassword({ ...password, confirm_password: e.target.value })}
                            minLength={8}
                            required
                        />
                    </label>

                    <button style={buttonStyle} disabled={saving}>
                        Update Password
                    </button>
                </form>
            </section>
        </div>
    );
}
