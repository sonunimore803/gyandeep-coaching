import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { ChevronDown, Eye, EyeOff, GraduationCap, Loader2, Shield } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { extractApiError } from "../../utils/format";
import { BrandLogo } from "../../components/common/BrandLogo";
import { ErrorAlert } from "../../components/common/UIPrimitives";
import { PublicLayout } from "../../components/layout/PublicLayout";

export function LoginPage() {
  const { user, login } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [portalType, setPortalType] = useState("staff");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [showDemo, setShowDemo] = useState(false);

  if (user) {
    return <Navigate to={user.role === "student" ? "/portal" : "/dashboard"} replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const loggedUser = await login({
        identifier: identifier.trim(),
        password,
        portal_type: portalType,
      });
      showToast(`Welcome back, ${loggedUser.full_name}!`, "success");
      navigate(loggedUser.role === "student" ? "/portal" : "/dashboard");
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (tab, id, pw) => {
    setPortalType(tab);
    setIdentifier(id);
    setPassword(pw);
    setError("");
  };

  return (
    <PublicLayout>
      <div className="max-w-md mx-auto px-4 py-12 sm:py-16">
        <div className="gyan-card p-6 sm:p-8 shadow-card">
          <div className="flex flex-col items-center text-center mb-6">
            <BrandLogo size="xl" showText={false} to={null} />
            <h1 className="font-display text-2xl font-bold text-gold-600 dark:text-gold-400 mt-4">
              Gyandeep Portal Login
            </h1>
            <p className="text-xs text-zinc-600 dark:text-stone-400 mt-1">
              ज्ञानदीप कोचिंग क्लासेस • Secure Access
            </p>
          </div>

          {/* Portal Tabs */}
          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-ivory-100 dark:bg-obsidian-800 border border-gold-500/20 mb-5">
            <button
              type="button"
              onClick={() => {
                setPortalType("staff");
                setError("");
              }}
              className={`flex items-center justify-center gap-2 rounded-lg py-2.5 text-xs font-bold transition ${
                portalType === "staff"
                  ? "bg-obsidian-950 text-gold-400 shadow-sm border border-gold-500/35"
                  : "text-zinc-600 dark:text-stone-400 hover:text-gold-500"
              }`}
            >
              <Shield className="h-3.5 w-3.5" />
              Admin / Teacher
            </button>
            <button
              type="button"
              onClick={() => {
                setPortalType("student");
                setError("");
              }}
              className={`flex items-center justify-center gap-2 rounded-lg py-2.5 text-xs font-bold transition ${
                portalType === "student"
                  ? "bg-obsidian-950 text-gold-400 shadow-sm border border-gold-500/35"
                  : "text-zinc-600 dark:text-stone-400 hover:text-gold-500"
              }`}
            >
              <GraduationCap className="h-3.5 w-3.5" />
              Student / Parent
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <ErrorAlert message={error} />

            <div>
              <label className="block text-xs font-semibold mb-1.5">
                {portalType === "staff"
                  ? "Email Address or Phone"
                  : "Registration ID (e.g., GYN-2026-001) or Parent WhatsApp"}
              </label>
              <input
                type="text"
                required
                className="gyan-input"
                placeholder={
                  portalType === "staff"
                    ? "admin@gyandeep.in or +919876543210"
                    : "GYN-2026-001 or student@123"
                }
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5">Password</label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  className="gyan-input pr-10"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-gold-500"
                  aria-label="Toggle password"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="gyan-btn-gold w-full py-3 text-sm"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Signing in...
                </>
              ) : (
                "Sign In"
              )}
            </button>
          </form>

          {portalType === "student" && (
            <p className="mt-4 text-center text-xs text-zinc-600 dark:text-stone-400">
              New student?{" "}
              <Link to="/register" className="text-gold-600 dark:text-gold-400 font-bold hover:underline">
                Register here
              </Link>
            </p>
          )}

          {/* Quick Demo Credentials Helper */}
          <div style={{display:" none\}} className="mt-6 pt-4 border-t border-gold-500/20">
            <button
              type="button"
              onClick={() => setShowDemo((s) => !s)}
              className="w-full flex items-center justify-between text-xs font-semibold text-zinc-500 dark:text-stone-400 hover:text-gold-500"
            >
              <span>Sample Seeded Accounts (Click to Fill)</span>
              <ChevronDown
                className={`h-4 w-4 transition-transform ${showDemo ? "rotate-180" : ""}`}
              />
            </button>
            {showDemo && (
              <div className="mt-3 grid grid-cols-1 gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => fillDemo("staff", "thimanshu4909@gmail.com", "Himanshu@7440")}
                  className="text-left rounded-lg border border-gold-500/25 p-2.5 hover:bg-gold-500/10 transition"
                >
                  <div className="font-bold text-gold-600 dark:text-gold-300">
                    Super Admin (Owner)
                  </div>
                  <div className="text-zinc-500 dark:text-stone-400">
                    thimanshu4909@gmail.com / Himanshu@7440
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => fillDemo("staff", "sharma@gyandeep.in", "Krishna@123")}
                  className="text-left rounded-lg border border-gold-500/25 p-2.5 hover:bg-gold-500/10 transition"
                >
                  <div className="font-bold text-gold-600 dark:text-gold-300">
                    Teacher (Sharma Sir • Class 5th–7th)
                  </div>
                  <div className="text-zinc-500 dark:text-stone-400">
                    sharma@gyandeep.in / Krishna@123
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => fillDemo("staff", "verma@gyandeep.in", "Krishna@123")}
                  className="text-left rounded-lg border border-gold-500/25 p-2.5 hover:bg-gold-500/10 transition"
                >
                  <div className="font-bold text-gold-600 dark:text-gold-300">
                    Teacher (Verma Mam • Class 8th–10th)
                  </div>
                  <div className="text-zinc-500 dark:text-stone-400">
                    verma@gyandeep.in / Krishna@123
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => fillDemo("student", "GYN-2026-001", "Krishna@123")}
                  className="text-left rounded-lg border border-gold-500/25 p-2.5 hover:bg-gold-500/10 transition"
                >
                  <div className="font-bold text-gold-600 dark:text-gold-300">
                    Student (Aarav Kumar • Class 10th)
                  </div>
                  <div className="text-zinc-500 dark:text-stone-400">
                    GYN-2026-001 / Krishna@123
                  </div>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </PublicLayout>
  );
}
