import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import "./Admin.css";
import { logo } from "../../constants";
import { getAdminSession, loginAdmin } from "../../services/authService.js";

export default function AdminLogin() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    getAdminSession()
      .then((res) => {
        if (active && res?.authenticated) {
          navigate("/admin", { replace: true });
        }
      })
      .catch(() => {
        // Not logged in
      })
      .finally(() => {
        if (active) setCheckingSession(false);
      });
    return () => {
      active = false;
    };
  }, [navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError("Please enter both your email address and password.");
      return;
    }

    setSubmitting(true);
    try {
      await loginAdmin(trimmedEmail, password);
      navigate("/admin", { replace: true });
    } catch (err) {
      setError(err.message || "Authentication failed. Please check your credentials.");
    } finally {
      setSubmitting(false);
    }
  };

  if (checkingSession) {
    return (
      <div className="admin-root admin-login-page">
        <div className="admin-login-card" style={{ textAlign: "center" }}>
          <div style={{ fontSize: 14, color: "#64748B", fontWeight: 600 }}>
            Verifying administrator session…
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="admin-root admin-login-page">
      <div className="admin-login-card">
        <div className="admin-login-brand">
          <img
            src={logo}
            alt="Al Agha Group"
            className="admin-login-logo"
          />
          <div>
            <div style={{ fontWeight: 700, fontSize: 17, color: "#0B1220" }}>
              Al Agha Group
            </div>
            <div style={{ fontSize: 11.5, color: "#64748B", fontWeight: 500 }}>
              Projects Management System
            </div>
          </div>
        </div>

        <span className="admin-badge-private">Authorized Access Only</span>
        <h1 style={{ fontSize: 23, fontWeight: 700, color: "#0B1220", marginBottom: 6 }}>
          Admin Sign In
        </h1>
        <p style={{ fontSize: 13.5, color: "#64748B", marginBottom: 22, lineHeight: 1.5 }}>
          Sign in with your administrator credentials to manage the MongoDB projects portfolio.
        </p>

        {error && (
          <div
            role="alert"
            style={{
              background: "#FEF2F2",
              border: "1px solid #FECACA",
              color: "#B91C1C",
              padding: "10px 12px",
              borderRadius: 9,
              fontSize: 13,
              marginBottom: 16,
              fontWeight: 500,
            }}
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="admin-field">
            <label className="admin-label" htmlFor="admin-email">
              Email Address
            </label>
            <input
              id="admin-email"
              type="email"
              autoComplete="email"
              className="admin-input"
              placeholder="admin@alaghagroup.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={submitting}
              required
            />
          </div>

          <div className="admin-field">
            <label className="admin-label" htmlFor="admin-password">
              Password
            </label>
            <div style={{ position: "relative" }}>
              <input
                id="admin-password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                className="admin-input"
                placeholder="Enter your password"
                style={{ paddingRight: 68 }}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={submitting}
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                style={{
                  position: "absolute",
                  right: 10,
                  top: "50%",
                  transform: "translateY(-50%)",
                  background: "none",
                  border: "none",
                  fontSize: 12,
                  fontWeight: 600,
                  color: "#2563EB",
                  cursor: "pointer",
                }}
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="admin-btn admin-btn-primary"
            style={{ width: "100%", padding: "11px 16px", fontSize: 14, marginTop: 6 }}
          >
            {submitting ? "Signing in…" : "Sign In to Dashboard"}
          </button>
        </form>
      </div>
    </div>
  );
}
