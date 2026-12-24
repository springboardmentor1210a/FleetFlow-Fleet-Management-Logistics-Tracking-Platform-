import React, { createContext, useContext, useEffect, useState } from "react";
import apiClient from "../api/client";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const raw = localStorage.getItem("fleetflow_user");
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem("fleetflow_token");
    if (!token) {
      setLoading(false);
      return;
    }
    apiClient
      .get("/auth/me")
      .then((res) => {
        setUser(res.data);
        localStorage.setItem("fleetflow_user", JSON.stringify(res.data));
      })
      .catch(() => {
        localStorage.removeItem("fleetflow_token");
        localStorage.removeItem("fleetflow_user");
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, []);

  const persistAuth = (data) => {
    localStorage.setItem("fleetflow_token", data.access_token);
    localStorage.setItem("fleetflow_user", JSON.stringify(data.user));
    setUser(data.user);
    return data.user;
  };

  const login = async (email, password) => {
    const res = await apiClient.post("/auth/login", { email, password });
    return persistAuth(res.data);
  };

  const register = async (payload) => {
    const res = await apiClient.post("/auth/register", payload);
    return persistAuth(res.data);
  };

  const oauthLogin = async (payload) => {
    const res = await apiClient.post("/auth/oauth2/sso-callback", payload);
    return persistAuth(res.data);
  };

  const updateUser = (updatedUser) => {
    setUser(updatedUser);
    localStorage.setItem("fleetflow_user", JSON.stringify(updatedUser));
  };

  const logout = async () => {
    try {
      await apiClient.post("/auth/logout");
    } catch {
      // ignore network error on logout
    }
    localStorage.removeItem("fleetflow_token");
    localStorage.removeItem("fleetflow_user");
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, oauthLogin, updateUser, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
