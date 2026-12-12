import { useEffect, useState } from "react";
import {
  Building2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  MessageSquareText,
  Save,
  UserCog,
} from "lucide-react";
import { authApi, settingsApi, whatsappApi } from "../../api/endpoints";
import { useAuth } from "../../context/AuthContext";
import { usePublicSettings } from "../../context/SettingsContext";
import { useToast } from "../../context/ToastContext";
import { extractApiError } from "../../utils/format";
import { ThemeToggle } from "../../components/common/ThemeToggle";
import { ErrorAlert, LoadingState } from "../../components/common/UIPrimitives";
import { DashboardLayout } from "../../components/layout/DashboardLayout";

const VARIABLES = [
  "{student_name}",
  "{parent_name}",
  "{class}",
  "{registration_no}",
  "{total_fees}",
  "{total_paid}",
  "{paid_amount}",
  "{pending_amount}",
  "{receipt_no}",
  "{marks}",
  "{total_marks}",
  "{rank}",
  "{subject}",
  "{test_title}",
  "{note_title}",
  "{coaching_name}",
  "{custom_note}",
];

export function SettingsPage() {
  const { user, updateUserLocal } = useAuth();
  const { refreshPublicSettings } = usePublicSettings();
  const { showToast } = useToast();
  const isStaff = user?.role === "super_admin" || user?.role === "teacher";
  const isSuperAdmin = user?.role === "super_admin";

  // Account Profile Form
  const [profileForm, setProfileForm] = useState({
    full_name: user?.full_name || "",
    email: user?.email || "",
    phone: user?.phone || "",
  });
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState("");

  // WhatsApp Templates
  const [templates, setTemplates] = useState([]);
  const [activeKey, setActiveKey] = useState("");
  const [tplBody, setTplBody] = useState("");
  const [tplTitle, setTplTitle] = useState("");
  const [savingTpl, setSavingTpl] = useState(false);

  // Coaching Profile
  const [coaching, setCoaching] = useState(null);
  const [savingCoaching, setSavingCoaching] = useState(false);

  // Password Change
  const [pwForm, setPwForm] = useState({
    current_password: "",
    new_password: "",
    confirm_password: "",
  });
  const [showPw, setShowPw] = useState(false);
  const [savingPw, setSavingPw] = useState(false);
  const [pwError, setPwError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (user) {
      setProfileForm({
        full_name: user.full_name || "",
        email: user.email || "",
        phone: user.phone || "",
      });
    }
  }, [user]);

  useEffect(() => {
    const loadAll = async () => {
      setLoading(true);
      try {
        if (isStaff) {
          const tpls = await whatsappApi.listTemplates();
          setTemplates(tpls);
          if (tpls.length > 0) {
            setActiveKey(tpls[0].key);
            setTplBody(tpls[0].body);
            setTplTitle(tpls[0].title);
          }
        }
        if (isSuperAdmin) {
          const info = await settingsApi.getPublic();
          setCoaching(info);
        }
      } catch (err) {
        showToast(extractApiError(err), "error");
      } finally {
        setLoading(false);
      }
    };
    loadAll();
  }, [isStaff, isSuperAdmin, showToast]);

  const selectTemplate = (tpl) => {
    setActiveKey(tpl.key);
    setTplBody(tpl.body);
    setTplTitle(tpl.title);
  };

  const insertVar = (token) => {
    setTplBody((prev) => `${prev}${prev.endsWith(" ") || prev.endsWith("\n") ? "" : " "}${token}`);
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setProfileError("");
    setSavingProfile(true);
    try {
      const payload = {
        full_name: profileForm.full_name.trim(),
      };
      if (profileForm.email.trim()) payload.email = profileForm.email.trim();
      if (profileForm.phone.trim()) payload.phone = profileForm.phone.trim();

      const updatedUser = await authApi.updateProfile(payload);
      updateUserLocal(updatedUser);
      showToast("Your account profile has been updated!", "success");
    } catch (err) {
      const msg = extractApiError(err);
      setProfileError(msg);
      showToast(msg, "error");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSaveTemplate = async (e) => {
    e.preventDefault();
    if (!activeKey) return;
    setSavingTpl(true);
    try {
      const updated = await whatsappApi.updateTemplate(activeKey, {
        title: tplTitle,
        body: tplBody,
      });
      setTemplates((prev) => prev.map((t) => (t.key === activeKey ? updated : t)));
      showToast("WhatsApp template updated!", "success");
    } catch (err) {
      showToast(extractApiError(err), "error");
    } finally {
      setSavingTpl(false);
    }
  };

  const handleSaveCoaching = async (e) => {
    e.preventDefault();
    if (!coaching) return;
    setSavingCoaching(true);
    try {
      const updated = await settingsApi.update(coaching);
      setCoaching(updated);
      await refreshPublicSettings();
      showToast("Institute profile saved! Landing page & footer updated.", "success");
    } catch (err) {
      showToast(extractApiError(err), "error");
    } finally {
      setSavingCoaching(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPwError("");
    if (pwForm.new_password.length < 6) {
      setPwError("New password must be at least 6 characters.");
      return;
    }
    if (pwForm.new_password !== pwForm.confirm_password) {
      setPwError("New password and confirm password do not match.");
      return;
    }

    setSavingPw(true);
    try {
      await authApi.changePassword({
        current_password: pwForm.current_password,
        new_password: pwForm.new_password,
      });
      setPwForm({ current_password: "", new_password: "", confirm_password: "" });
      showToast("Password changed successfully! Use your new password on next login.", "success");
    } catch (err) {
      const msg = extractApiError(err);
      setPwError(msg);
      showToast(msg, "error");
    } finally {
      setSavingPw(false);
    }
  };

  return (
    <DashboardLayout
      title="Settings & Account"
      subtitle="Manage institute profile, WhatsApp templates, your account profile, and password"
    >
      {loading ? (
        <LoadingState label="Loading settings..." />
      ) : (
        <div className="space-y-6">
          {/* Coaching Profile (Super Admin Only) */}
          {isSuperAdmin && coaching && (
            <div className="gyan-card p-6">
              <div className="flex items-center gap-2 pb-4 border-b border-gold-500/20">
                <Building2 className="h-5 w-5 text-gold-500" />
                <div>
                  <h2 className="font-bold text-base">Coaching Institute Details (Live Landing &amp; Footer)</h2>
                  <p className="text-xs text-zinc-500 dark:text-stone-400">
                    Updates immediately reflect on the public Landing Page, Footer, WhatsApp messages, and official PDF Fee Receipts.
                  </p>
                </div>
              </div>

              <form onSubmit={handleSaveCoaching} className="mt-5 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Coaching Name *</label>
                    <input
                      type="text"
                      required
                      className="gyan-input text-sm"
                      value={coaching.coaching_name}
                      onChange={(e) =>
                        setCoaching({ ...coaching, coaching_name: e.target.value })
                      }
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Academic Year *</label>
                    <input
                      type="text"
                      required
                      className="gyan-input text-sm"
                      value={coaching.academic_year}
                      onChange={(e) =>
                        setCoaching({ ...coaching, academic_year: e.target.value })
                      }
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Phone *</label>
                    <input
                      type="text"
                      required
                      className="gyan-input text-sm"
                      value={coaching.phone}
                      onChange={(e) => setCoaching({ ...coaching, phone: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      Inquiry WhatsApp Number (with Country Code) *
                    </label>
                    <input
                      type="text"
                      required
                      className="gyan-input text-sm"
                      value={coaching.whatsapp_number}
                      onChange={(e) =>
                        setCoaching({ ...coaching, whatsapp_number: e.target.value })
                      }
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Email *</label>
                    <input
                      type="email"
                      required
                      className="gyan-input text-sm"
                      value={coaching.email}
                      onChange={(e) => setCoaching({ ...coaching, email: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Tagline *</label>
                    <input
                      type="text"
                      required
                      className="gyan-input text-sm"
                      value={coaching.tagline}
                      onChange={(e) => setCoaching({ ...coaching, tagline: e.target.value })}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Address *</label>
                  <input
                    type="text"
                    required
                    className="gyan-input text-sm"
                    value={coaching.address}
                    onChange={(e) => setCoaching({ ...coaching, address: e.target.value })}
                  />
                </div>

                <div className="flex justify-end">
                  <button type="submit" disabled={savingCoaching} className="gyan-btn-gold text-sm">
                    {savingCoaching ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
                    Update Institute Profile
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* My Profile + Change Password */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="gyan-card p-6">
              <div className="flex items-center gap-2 mb-4">
                <UserCog className="h-5 w-5 text-gold-500" />
                <div>
                  <h2 className="font-bold text-base">My Account Profile</h2>
                  <p className="text-xs text-zinc-500 dark:text-stone-400">
                    Update your login Name, Email, or Phone number directly in database.
                  </p>
                </div>
              </div>

              <form onSubmit={handleSaveProfile} className="space-y-3">
                <ErrorAlert message={profileError} />
                <div>
                  <label className="block text-xs font-semibold mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    className="gyan-input text-sm"
                    value={profileForm.full_name}
                    onChange={(e) =>
                      setProfileForm({ ...profileForm, full_name: e.target.value })
                    }
                  />
                </div>
                {user?.role !== "student" && (
                  <div>
                    <label className="block text-xs font-semibold mb-1">Login Email</label>
                    <input
                      type="email"
                      required
                      className="gyan-input text-sm"
                      value={profileForm.email}
                      onChange={(e) =>
                        setProfileForm({ ...profileForm, email: e.target.value })
                      }
                    />
                  </div>
                )}
                <div>
                  <label className="block text-xs font-semibold mb-1">Phone Number</label>
                  <input
                    type="tel"
                    minLength={10}
                    className="gyan-input text-sm"
                    placeholder="e.g., 9800000001"
                    value={profileForm.phone}
                    onChange={(e) =>
                      setProfileForm({ ...profileForm, phone: e.target.value })
                    }
                  />
                </div>
                <button type="submit" disabled={savingProfile} className="gyan-btn-gold text-sm">
                  {savingProfile ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4" />
                  )}
                  Save Profile
                </button>
              </form>
            </div>

            <div className="gyan-card p-6">
              <div className="flex items-center justify-between gap-2 mb-4">
                <div className="flex items-center gap-2">
                  <KeyRound className="h-5 w-5 text-gold-500" />
                  <h2 className="font-bold text-base">Change Password</h2>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPw((s) => !s)}
                  className="text-xs font-semibold text-gold-600 dark:text-gold-400 inline-flex items-center gap-1"
                >
                  {showPw ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  {showPw ? "Hide" : "Show"}
                </button>
              </div>
              <form onSubmit={handleChangePassword} className="space-y-3">
                <ErrorAlert message={pwError} />
                <div>
                  <label className="block text-xs font-semibold mb-1">Current Password *</label>
                  <input
                    type={showPw ? "text" : "password"}
                    required
                    placeholder="Enter current password"
                    className="gyan-input text-sm"
                    value={pwForm.current_password}
                    onChange={(e) =>
                      setPwForm({ ...pwForm, current_password: e.target.value })
                    }
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">New Password *</label>
                  <input
                    type={showPw ? "text" : "password"}
                    required
                    minLength={6}
                    placeholder="Min 6 characters"
                    className="gyan-input text-sm"
                    value={pwForm.new_password}
                    onChange={(e) =>
                      setPwForm({ ...pwForm, new_password: e.target.value })
                    }
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Confirm New Password *</label>
                  <input
                    type={showPw ? "text" : "password"}
                    required
                    minLength={6}
                    placeholder="Re-enter new password"
                    className="gyan-input text-sm"
                    value={pwForm.confirm_password}
                    onChange={(e) =>
                      setPwForm({ ...pwForm, confirm_password: e.target.value })
                    }
                  />
                </div>
                <button type="submit" disabled={savingPw} className="gyan-btn-gold text-sm">
                  {savingPw && <Loader2 className="h-4 w-4 animate-spin" />}
                  Update Password
                </button>
              </form>
            </div>
          </div>

          {/* WhatsApp Templates Editor (Staff) */}
          {isStaff && templates.length > 0 && (
            <div className="gyan-card p-6">
              <div className="flex items-center gap-2 pb-4 border-b border-gold-500/20">
                <MessageSquareText className="h-5 w-5 text-gold-500" />
                <div>
                  <h2 className="font-bold text-base">
                    WhatsApp Message Templates (Click-to-Chat &amp; Cloud API)
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-stone-400">
                    Customize pre-filled messages for Fee Reminders, Receipts, Test Marks, Notes Alerts, and Announcements.
                  </p>
                </div>
              </div>

              <div className="mt-5 grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="space-y-2">
                  {templates.map((tpl) => (
                    <button
                      key={tpl.key}
                      type="button"
                      onClick={() => selectTemplate(tpl)}
                      className={`w-full text-left rounded-xl border p-3.5 transition ${
                        activeKey === tpl.key
                          ? "border-gold-500 bg-gold-500/15"
                          : "border-gold-500/20 hover:border-gold-500/45"
                      }`}
                    >
                      <div className="text-sm font-bold">{tpl.title}</div>
                      <div className="text-[11px] uppercase tracking-wider text-gold-600 dark:text-gold-400 mt-0.5">
                        {tpl.key}
                      </div>
                    </button>
                  ))}
                </div>

                <form onSubmit={handleSaveTemplate} className="lg:col-span-2 space-y-4">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Template Title</label>
                    <input
                      type="text"
                      required
                      className="gyan-input text-sm"
                      value={tplTitle}
                      onChange={(e) => setTplTitle(e.target.value)}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1.5">
                      Click to Insert Variable
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {VARIABLES.map((token) => (
                        <button
                          key={token}
                          type="button"
                          onClick={() => insertVar(token)}
                          className="rounded-lg border border-gold-500/30 bg-gold-500/10 px-2.5 py-1 text-[11px] font-mono font-semibold text-gold-700 dark:text-gold-300 hover:bg-gold-500/20"
                        >
                          {token}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1">Message Body</label>
                    <textarea
                      rows={7}
                      required
                      className="gyan-input text-sm leading-relaxed"
                      value={tplBody}
                      onChange={(e) => setTplBody(e.target.value)}
                    />
                  </div>

                  <div className="flex justify-end">
                    <button type="submit" disabled={savingTpl} className="gyan-btn-gold text-sm">
                      {savingTpl ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Save className="h-4 w-4" />
                      )}
                      Save Template
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* Theme Preference */}
          <div className="gyan-card p-6 flex items-center justify-between gap-4">
            <div>
              <h2 className="font-bold text-base">Theme Preference</h2>
              <p className="text-xs text-zinc-500 dark:text-stone-400 mt-1">
                Switch between premium Black &amp; Gold Dark Mode and Ivory Light Mode.
              </p>
            </div>
            <ThemeToggle />
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
