
import React, { useEffect, useState } from "react";

import { API } from "./config";

export default function Profile({ token, user }) {
    const [profile, setProfile] = useState(null);
    const [form, setForm] = useState({
        username: "",
        email: "",
        full_name: "",
        phone: "",
        license_expiry: ""
    });
    const [password, setPassword] = useState({
        current_password: "",
        new_password: ""
    });
    const [message, setMessage] = useState("");
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(true);
    const [licenseFile, setLicenseFile] = useState(null);
    const [uploadingLicense, setUploadingLicense] = useState(false);

    const headers = {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json"
    };

    const loadProfile = async () => {
        try {
            const response = await fetch(`${API}/profile`, { headers });
            const data = await response.json();

            if (!response.ok) throw new Error(data.detail || "Could not load profile");

            setProfile(data);
            setForm({
                username: data.username || "",
                email: data.email || "",
                full_name: data.driver_details?.full_name || "",
                phone: data.driver_details?.phone || "",
                license_expiry: data.driver_details?.license_expiry || ""
            });
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (token) {
            setLoading(true);
            loadProfile();
        }
    }, [token]);
    const updateAccount = async (e) => {
        e.preventDefault();
        setMessage("");
        setError("");

        try {
            const response = await fetch(`${API}/profile`, {
                method: "PATCH",
                headers,
                body: JSON.stringify({
                    username: form.username,
                    email: form.email
                })
            });

            const data = await response.json();
            if (!response.ok) throw new Error(data.detail || "Update failed");

            setMessage("Account details updated.");
            await loadProfile();
        } catch (err) {
            setError(err.message);
        }
    };

    const updateDriver = async (e) => {
        e.preventDefault();
        setMessage("");
        setError("");

        try {
            const response = await fetch(`${API}/profile/driver`, {
                method: "PATCH",
                headers,
                body: JSON.stringify({
                    full_name: form.full_name,
                    phone: form.phone,
                    license_expiry: form.license_expiry || null
                })
            });

            const data = await response.json();
            if (!response.ok) throw new Error(data.detail || "Update failed");

            setMessage("Driver details updated.");
            await loadProfile();
        } catch (err) {
            setError(err.message);
        }
    };

    const uploadLicenseDocument = async () => {
        if (!licenseFile) {
            setError("Please select a licence document.");
            return;
        }

        setMessage("");
        setError("");
        setUploadingLicense(true);

        try {
            const formData = new FormData();
            formData.append("license_document", licenseFile);

            const response = await fetch(
                `${API}/profile/driver/license-document`,
                {
                    method: "POST",
                    headers: {
                        Authorization: `Bearer ${token}`
                    },
                    body: formData
                }
            );

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.detail || "Upload failed");
            }

            setMessage("Licence document uploaded successfully.");
            setLicenseFile(null);
            await loadProfile();
        } catch (err) {
            setError(err.message);
        } finally {
            setUploadingLicense(false);
        }
    };

    const viewLicenseDocument = async () => {
        const documentWindow = window.open("about:blank", "_blank");

        try {
            const response = await fetch(
                `${API}/profile/driver/license-document`,
                {
                    headers: {
                        Authorization: `Bearer ${token}`
                    }
                }
            );

            if (!response.ok) {
                const data = await response.json();
                throw new Error(data.detail || "Could not open document");
            }

            const blob = await response.blob();
            const fileURL = URL.createObjectURL(blob);

            if (documentWindow) {
                documentWindow.location.href = fileURL;
            } else {
                window.location.href = fileURL;
            }

            setTimeout(() => URL.revokeObjectURL(fileURL), 60000);
        } catch (err) {
            if (documentWindow) documentWindow.close();
            setError(err.message);
        }
    };

    const changePassword = async (e) => {
        e.preventDefault();
        setMessage("");
        setError("");

        try {
            const response = await fetch(`${API}/profile/password`, {
                method: "PATCH",
                headers,
                body: JSON.stringify(password)
            });

            const data = await response.json();
            if (!response.ok) throw new Error(data.detail || "Password change failed");

            setMessage("Password changed successfully.");
            setPassword({ current_password: "", new_password: "" });
        } catch (err) {
            setError(err.message);
        }
    };

    if (loading) return <p>Loading profile...</p>;
    if (!profile) return <p style={{ color: "red" }}>{error || "Could not load profile."}</p>;

    const fieldStyle = {
        display: "block",
        width: "100%",
        padding: "10px",
        marginTop: "6px",
        marginBottom: "14px",
        border: "1px solid #ccc",
        borderRadius: "6px",
        boxSizing: "border-box"
    };

    const buttonStyle = {
        padding: "10px 18px",
        border: "none",
        borderRadius: "6px",
        cursor: "pointer",
        background: "#2563eb",
        color: "white"
    };

    return (
        <div style={{ maxWidth: "750px", padding: "20px" }}>
            <h2>My Profile</h2>

            <p><strong>Role:</strong> {profile?.role}</p>
            <p><strong>User ID:</strong> {profile?.id}</p>
            <p>
                <strong>Account Status:</strong>{" "}
                {profile?.is_approved ? "Approved" : "Pending Approval"}
            </p>

            {message && <p style={{ color: "green" }}>{message}</p>}
            {error && <p style={{ color: "red" }}>{error}</p>}

            <form onSubmit={updateAccount}>
                <h3>Account Details</h3>

                <label>Username</label>
                <input
                    style={fieldStyle}
                    value={form.username}
                    onChange={e => setForm({ ...form, username: e.target.value })}
                    required
                />

                <label>Email</label>
                <input
                    type="email"
                    style={fieldStyle}
                    value={form.email}
                    onChange={e => setForm({ ...form, email: e.target.value })}
                    required
                />

                <button style={buttonStyle}>Save Account Details</button>
            </form>

            {profile?.role === "Driver" && profile.driver_details && (
                <form onSubmit={updateDriver} style={{ marginTop: "30px" }}>
                    <h3>Driver Details</h3>

                    <label>Full Name</label>
                    <input
                        style={fieldStyle}
                        value={form.full_name}
                        onChange={e => setForm({ ...form, full_name: e.target.value })}
                        required
                    />

                    <label>Phone</label>
                    <input
                        style={fieldStyle}
                        value={form.phone}
                        onChange={e => setForm({ ...form, phone: e.target.value })}
                        required
                    />

                    <label>Licence Number</label>
                    <input style={fieldStyle} value={profile.driver_details.license_number || ""} disabled />

                    <label>Licence Expiry</label>
                    <input
                        type="date"
                        style={fieldStyle}
                        value={profile.driver_details.license_expiry || ""}
                        disabled
                    />

                    <p>
                        Licence document:{" "}
                        {profile.driver_details.has_license_document ? "Uploaded" : "Not uploaded"}
                    </p>

                    {profile.driver_details.has_license_document && (
                        <button
                            type="button"
                            style={buttonStyle}
                            onClick={viewLicenseDocument}
                        >
                            View Licence Document
                        </button>
                    )}

                    <label style={{ display: "block", marginTop: "15px" }}>
                        Upload or Replace Licence Document (PDF, JPG, PNG — Max 5 MB)
                    </label>

                    <input
                        type="file"
                        accept=".pdf,.jpg,.jpeg,.png"
                        onChange={e => setLicenseFile(e.target.files[0] || null)}
                        style={{ marginTop: "8px", marginBottom: "12px" }}
                    />

                    <button
                        type="button"
                        style={buttonStyle}
                        onClick={uploadLicenseDocument}
                        disabled={!licenseFile || uploadingLicense}
                    >
                        {uploadingLicense ? "Uploading..." : "Upload Licence Document"}
                    </button>

                    <button style={buttonStyle}>Save Driver Details</button>
                </form>
            )}

            <form onSubmit={changePassword} style={{ marginTop: "30px" }}>
                <h3>Change Password</h3>

                <label>Current Password</label>
                <input
                    type="password"
                    style={fieldStyle}
                    value={password.current_password}
                    onChange={e => setPassword({ ...password, current_password: e.target.value })}
                    required
                />

                <label>New Password</label>
                <input
                    type="password"
                    minLength="8"
                    style={fieldStyle}
                    value={password.new_password}
                    onChange={e => setPassword({ ...password, new_password: e.target.value })}
                    required
                />

                <button style={buttonStyle}>Change Password</button>
            </form>
        </div>
    );
}
