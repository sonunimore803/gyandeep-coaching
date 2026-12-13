import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Camera,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  UserPlus,
  X,
} from "lucide-react";
import { studentsApi } from "../../api/endpoints";
import { ALLOWED_CLASSES, extractApiError } from "../../utils/format";
import { useToast } from "../../context/ToastContext";
import { BrandLogo } from "../../components/common/BrandLogo";
import { ErrorAlert } from "../../components/common/UIPrimitives";
import { PublicLayout } from "../../components/layout/PublicLayout";

export function RegisterPage() {
  const [searchParams] = useSearchParams();
  const initialClass = ALLOWED_CLASSES.includes(searchParams.get("class"))
    ? searchParams.get("class")
    : "10th";

  const { showToast } = useToast();
  const [form, setForm] = useState({
    student_name: "",
    class_name: initialClass,
    school_name: "",
    parent_name: "",
    parent_whatsapp: "",
    address: "",
    password: "",
  });
  const [photoFile, setPhotoFile] = useState(null);
  const [photoPreview, setPhotoPreview] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  const handlePhotoChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setError("Photo size must be 5 MB or less.");
      return;
    }
    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
    setError("");
  };

  const clearPhoto = () => {
    setPhotoFile(null);
    setPhotoPreview("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    const waDigits = form.parent_whatsapp.replace(/\D/g, "");
    if (waDigits.length < 10) {
      setError("Please enter a valid 10-digit Parent WhatsApp number.");
      return;
    }
    if (form.password.length < 6) {
      setError("Portal password must be at least 6 characters.");
      return;
    }

    const fd = new FormData();
    fd.append("student_name", form.student_name.trim());
    fd.append("class_name", form.class_name);
    fd.append("school_name", form.school_name.trim());
    fd.append("parent_name", form.parent_name.trim());
    fd.append("parent_whatsapp", form.parent_whatsapp.trim());
    fd.append("address", form.address.trim());
    fd.append("password", form.password);
    if (photoFile) {
      fd.append("photo", photoFile);
    }

    setSubmitting(true);
    try {
      const data = await studentsApi.publicRegister(fd);
      setResult(data);
      showToast("Registration submitted successfully!", "success");
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (result) {
    return (
      <PublicLayout>
        <div className="max-w-xl mx-auto px-4 py-14">
          <div className="gyan-card p-8 text-center border-gold-500/40">
            <div className="h-16 w-16 rounded-full bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center mx-auto mb-4">
              <CheckCircle2 className="h-8 w-8 text-emerald-500" />
            </div>
            <h1 className="font-display text-2xl font-bold text-gold-600 dark:text-gold-400">
              Registration Complete!
            </h1>
            <p className="text-sm text-zinc-600 dark:text-stone-300 mt-2">
              {result.message}
            </p>

            <div className="mt-6 rounded-2xl border border-gold-500/30 bg-gold-500/10 p-5 text-left space-y-2.5">
              <div className="flex justify-between text-sm">
                <span className="text-zinc-600 dark:text-stone-400">Registration ID:</span>
                <span className="font-mono font-bold text-gold-700 dark:text-gold-300">
                  {result.registration_no}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-zinc-600 dark:text-stone-400">Student Name:</span>
                <span className="font-semibold">{result.student_name}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-zinc-600 dark:text-stone-400">Class Applied:</span>
                <span className="font-semibold">Class {result.class_name}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-zinc-600 dark:text-stone-400">Portal Status:</span>
                <span className="font-bold uppercase text-emerald-500">
                  {result.approval_status}
                </span>
              </div>
              <p className="text-xs text-zinc-600 dark:text-stone-400 pt-2 border-t border-gold-500/20">
                {result.login_hint}
              </p>
            </div>

            <div className="mt-6 flex flex-col sm:flex-row gap-3 justify-center">
              <button
                type="button"
                onClick={() => {
                  setResult(null);
                  setForm({
                    student_name: "",
                    class_name: initialClass,
                    school_name: "",
                    parent_name: "",
                    parent_whatsapp: "",
                    address: "",
                    password: "",
                  });
                  clearPhoto();
                }}
                className="gyan-btn-outline text-sm"
              >
                Register Another Student
              </button>
              <Link to="/login" className="gyan-btn-gold text-sm">
                Go to Login
              </Link>
            </div>
          </div>
        </div>
      </PublicLayout>
    );
  }

  return (
    <PublicLayout>
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
        <div className="gyan-card p-6 sm:p-10 shadow-card">
          <div className="flex flex-col sm:flex-row items-center gap-4 pb-6 border-b border-gold-500/20 text-center sm:text-left">
            <BrandLogo size="lg" showText={false} to={null} />
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-gold-600 dark:text-gold-400">
                Student Admission Form
              </h1>
              <p className="text-sm text-zinc-600 dark:text-stone-400 mt-1">
                प्रवेश पंजीकरण फॉर्म • Classes 5th to 10th (Gyandeep Coaching Classes)
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="mt-6 space-y-5">
            <ErrorAlert message={error} />

            {/* Photo Optional Upload */}
            <div className="flex flex-col sm:flex-row items-center gap-4 p-4 rounded-xl border border-dashed border-gold-500/35 bg-gold-500/5">
              {photoPreview ? (
                <div className="relative">
                  <img
                    src={photoPreview}
                    alt="Preview"
                    className="h-20 w-20 rounded-full object-cover ring-2 ring-gold-500"
                  />
                  <button
                    type="button"
                    onClick={clearPhoto}
                    className="absolute -top-1 -right-1 rounded-full bg-red-600 text-white p-1"
                    title="Remove photo"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ) : (
                <div className="h-20 w-20 rounded-full bg-gold-500/10 border border-gold-500/30 flex items-center justify-center shrink-0">
                  <Camera className="h-7 w-7 text-gold-500" />
                </div>
              )}
              <div className="text-center sm:text-left flex-1">
                <div className="text-sm font-semibold">Student Photo (Optional)</div>
                <p className="text-xs text-zinc-600 dark:text-stone-400 mt-0.5">
                  JPG, PNG, or WEBP up to 5 MB.
                </p>
                <label className="mt-2 inline-flex cursor-pointer items-center gap-2 rounded-lg border border-gold-500/35 px-3 py-1.5 text-xs font-semibold hover:bg-gold-500/10 transition">
                  <span>{photoFile ? "Change Photo" : "Choose Photo"}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handlePhotoChange}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1.5">
                  Student Full Name *
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  placeholder="e.g., Aarav Sharma"
                  className="gyan-input"
                  value={form.student_name}
                  onChange={(e) => setForm({ ...form, student_name: e.target.value })}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1.5">
                  Class (कक्षा) *
                </label>
                <select
                  className="gyan-input"
                  value={form.class_name}
                  onChange={(e) => setForm({ ...form, class_name: e.target.value })}
                >
                  {ALLOWED_CLASSES.map((c) => (
                    <option key={c} value={c}>
                      Class {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1.5">
                  School Name *
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  placeholder="e.g., St. Xavier's High School"
                  className="gyan-input"
                  value={form.school_name}
                  onChange={(e) => setForm({ ...form, school_name: e.target.value })}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1.5">
                  Parent / Guardian Name *
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  placeholder="e.g., Suresh Sharma"
                  className="gyan-input"
                  value={form.parent_name}
                  onChange={(e) => setForm({ ...form, parent_name: e.target.value })}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1.5">
                  Parent WhatsApp Number *
                </label>
                <input
                  type="tel"
                  required
                  placeholder="e.g., 9876543210"
                  className="gyan-input"
                  value={form.parent_whatsapp}
                  onChange={(e) => setForm({ ...form, parent_whatsapp: e.target.value })}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1.5">
                  Student Portal Password *
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={6}
                    placeholder="Min 6 characters"
                    className="gyan-input pr-10"
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-gold-500"
                    aria-label="Toggle password visibility"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5">
                Residential Address *
              </label>
              <textarea
                required
                rows={3}
                minLength={3}
                placeholder="House No, Street / Mohalla, Landmark"
                className="gyan-input"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
              />
            </div>

            <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-4">
              <p className="text-xs text-zinc-600 dark:text-stone-400">
                Instant access: Log in right after registering to open Notes, Online MCQ Tests, and Results.
              </p>
              <button
                type="submit"
                disabled={submitting}
                className="gyan-btn-gold px-7 py-3 w-full sm:w-auto shrink-0"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Submitting...
                  </>
                ) : (
                  <>
                    <UserPlus className="h-4 w-4" />
                    Submit Registration
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </PublicLayout>
  );
}
