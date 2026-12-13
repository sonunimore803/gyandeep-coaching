import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Award,
  Check,
  Edit3,
  ExternalLink,
  IndianRupee,
  Loader2,
  MessageCircle,
  Plus,
  Power,
  Search,
  Users,
  X,
} from "lucide-react";
import { studentsApi, testsApi } from "../../api/endpoints";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { ALLOWED_CLASSES, extractApiError, formatINR } from "../../utils/format";
import {
  ConfirmDialog,
  EmptyState,
  ErrorAlert,
  LoadingState,
  Modal,
  StatusBadge,
  StudentAvatar,
} from "../../components/common/UIPrimitives";
import { ReportCardAnalytics } from "../../components/common/ReportCardAnalytics";
import { WhatsAppSendModal } from "../../components/common/WhatsAppSendModal";
import { DashboardLayout } from "../../components/layout/DashboardLayout";

export function StudentsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [searchParams] = useSearchParams();

  const availableClasses =
    user?.role === "teacher" ? user.assigned_classes || [] : ALLOWED_CLASSES;

  const [statusTab, setStatusTab] = useState(searchParams.get("status") || "all");
  const [classFilter, setClassFilter] = useState("");
  const [activeFilter, setActiveFilter] = useState("all");
  const [search, setSearch] = useState(searchParams.get("search") || "");

  const [students, setStudents] = useState([]);
  const [counts, setCounts] = useState({ pending: 0, approved: 0, rejected: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Add / Edit modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState(null);
  const [formState, setFormState] = useState({
    student_name: "",
    class_name: availableClasses[0] || "10th",
    school_name: "",
    parent_name: "",
    parent_whatsapp: "",
    address: "",
    password: "",
  });
  const [photoFile, setPhotoFile] = useState(null);
  const [saving, setSaving] = useState(false);

  // Reject modal
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState("");

  // Activate/Deactivate confirm
  const [statusTarget, setStatusTarget] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);

  // WhatsApp modal
  const [waStudent, setWaStudent] = useState(null);
  const [waInitialTemplate, setWaInitialTemplate] = useState("fee_reminder");

  // Yearly Report Card Modal
  const [reportTarget, setReportTarget] = useState(null);
  const [reportCard, setReportCard] = useState(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [reportError, setReportError] = useState("");

  const loadStudents = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = {};
      if (classFilter) params.class_name = classFilter;
      if (statusTab !== "all") params.approval_status = statusTab;
      if (activeFilter !== "all") params.is_active = activeFilter === "active";
      if (search.trim()) params.search = search.trim();

      const res = await studentsApi.list(params);
      setStudents(res.items);
      setCounts({
        pending: res.pending_count,
        approved: res.approved_count,
        rejected: res.rejected_count,
      });
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, [classFilter, statusTab, activeFilter, search]);

  useEffect(() => {
    const timer = setTimeout(loadStudents, 180);
    return () => clearTimeout(timer);
  }, [loadStudents]);

  const openAddModal = () => {
    setEditingStudent(null);
    setFormState({
      student_name: "",
      class_name: availableClasses[0] || "10th",
      school_name: "",
      parent_name: "",
      parent_whatsapp: "",
      address: "",
      password: "",
    });
    setPhotoFile(null);
    setFormOpen(true);
  };

  const openEditModal = (s) => {
    setEditingStudent(s);
    setFormState({
      student_name: s.student_name,
      class_name: s.class_name,
      school_name: s.school_name,
      parent_name: s.parent_name,
      parent_whatsapp: s.parent_whatsapp,
      address: s.address,
      password: "",
    });
    setPhotoFile(null);
    setFormOpen(true);
  };

  const handleSaveStudent = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingStudent) {
        await studentsApi.update(editingStudent.id, {
          student_name: formState.student_name.trim(),
          class_name: formState.class_name,
          school_name: formState.school_name.trim(),
          parent_name: formState.parent_name.trim(),
          parent_whatsapp: formState.parent_whatsapp.trim(),
          address: formState.address.trim(),
        });
        if (photoFile) {
          await studentsApi.uploadPhoto(editingStudent.id, photoFile);
        }
        showToast("Student record updated!", "success");
      } else {
        const fd = new FormData();
        fd.append("student_name", formState.student_name.trim());
        fd.append("class_name", formState.class_name);
        fd.append("school_name", formState.school_name.trim());
        fd.append("parent_name", formState.parent_name.trim());
        fd.append("parent_whatsapp", formState.parent_whatsapp.trim());
        fd.append("address", formState.address.trim());
        if (formState.password.trim()) {
          fd.append("password", formState.password.trim());
        }
        if (photoFile) {
          fd.append("photo", photoFile);
        }
        await studentsApi.create(fd);
        showToast("Student added and approved!", "success");
      }
      setFormOpen(false);
      loadStudents();
    } catch (err) {
      showToast(extractApiError(err), "error");
    } finally {
      setSaving(false);
    }
  };

  const handleApprove = async (student) => {
    setActionLoading(true);
    try {
      await studentsApi.setApproval(student.id, { approval_status: "approved" });
      showToast(`${student.student_name} approved!`, "success");
      loadStudents();
    } catch (err) {
      showToast(extractApiError(err), "error");
    } finally {
      setActionLoading(false);
    }
  };

  const handleRejectSubmit = async (e) => {
    e.preventDefault();
    if (!rejectTarget) return;
    setActionLoading(true);
    try {
      await studentsApi.setApproval(rejectTarget.id, {
        approval_status: "rejected",
        rejection_reason: rejectReason.trim() || null,
      });
      showToast(`${rejectTarget.student_name} marked as rejected.`, "info");
      setRejectTarget(null);
      setRejectReason("");
      loadStudents();
    } catch (err) {
      showToast(extractApiError(err), "error");
    } finally {
      setActionLoading(false);
    }
  };

  const handleToggleActive = async () => {
    if (!statusTarget) return;
    setActionLoading(true);
    try {
      await studentsApi.setStatus(statusTarget.id, !statusTarget.is_active);
      showToast(
        `${statusTarget.student_name} is now ${!statusTarget.is_active ? "Active" : "Deactivated"}.`,
        "success"
      );
      setStatusTarget(null);
      loadStudents();
    } catch (err) {
      showToast(extractApiError(err), "error");
    } finally {
      setActionLoading(false);
    }
  };

  const openWhatsAppForStudent = (student) => {
    const defaultTpl =
      student.pending_fees > 0
        ? "fee_reminder"
        : student.approval_status === "approved"
        ? "admission_approved"
        : "general_announcement";
    setWaInitialTemplate(defaultTpl);
    setWaStudent(student);
  };

  const openReportCardModal = async (student) => {
    setReportTarget(student);
    setReportCard(null);
    setReportError("");
    setReportLoading(true);
    try {
      const data = await testsApi.studentReportCard(student.id);
      setReportCard(data);
    } catch (err) {
      setReportError(extractApiError(err));
    } finally {
      setReportLoading(false);
    }
  };

  const buildReportCardWhatsAppUrl = () => {
    if (!reportCard) return "#";
    const digits = (reportCard.parent_whatsapp || "").replace(/\D/g, "");
    const phone = digits.length === 10 ? `91${digits}` : digits;
    const diff = reportCard.relative_diff_vs_class_avg;
    const standing =
      diff > 0
        ? `+${diff} Marks Ahead of Class Avg`
        : diff < 0
        ? `${diff} Marks Below Class Avg`
        : "On Par with Class Avg";

    const strongText =
      reportCard.strong_subjects.length > 0
        ? reportCard.strong_subjects.join(", ")
        : "Building foundation";
    const weakText =
      reportCard.weak_subjects.length > 0
        ? reportCard.weak_subjects.join(", ")
        : "None (All subjects at or above class average)";

    const subjectLines = reportCard.subject_strengths
      .map(
        (s) =>
          `• ${s.subject}: ${s.student_avg} vs Class Avg ${s.class_avg} (${
            s.diff_vs_class_avg >= 0 ? "+" : ""
          }${s.diff_vs_class_avg}) — ${s.strength_label}`
      )
      .join("\n");

    const message =
      `Namaste ${reportCard.parent_name} ji,\n` +
      `*Yearly Progress Report Card — ${reportCard.coaching_name}*\n` +
      `Session: ${reportCard.academic_year}\n\n` +
      `Student: *${reportCard.student_name}* (Class ${reportCard.class_name})\n` +
      `Reg ID: ${reportCard.registration_no}\n` +
      `Tests Evaluated: ${reportCard.total_tests_taken}\n` +
      `Total Marks: *${reportCard.total_marks_scored} / ${reportCard.total_max_marks}*\n` +
      `Class Average Total: ${reportCard.class_avg_total_marks}\n` +
      `Relative Standing: *${standing}*\n` +
      `Class Rank: *${
        reportCard.overall_class_rank
          ? `Rank #${reportCard.overall_class_rank} of ${reportCard.total_ranked_students}`
          : "N/A"
      }*\n\n` +
      `*Strong Subjects:* ${strongText}\n` +
      `*Needs Focus:* ${weakText}\n` +
      (subjectLines ? `\n*Subject Summary:*\n${subjectLines}\n` : "") +
      `\nRegards,\n${reportCard.coaching_name}`;

    return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
  };

  return (
    <DashboardLayout
      title="Students Management"
      subtitle={
        user?.role === "teacher"
          ? `Restricted to your assigned classes: ${availableClasses.join(", ") || "None"}`
          : "Approve registrations, search by class, manage students & send WhatsApp updates"
      }
    >
      <div className="space-y-5">
        {/* Top Action & Filter Bar */}
        <div className="gyan-card p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Approval Status Tabs */}
            <div className="flex flex-wrap gap-2">
              {[
                { key: "all", label: "All" },
                { key: "pending", label: `Pending (${counts.pending})` },
                { key: "approved", label: `Approved (${counts.approved})` },
                { key: "rejected", label: `Rejected (${counts.rejected})` },
              ].map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setStatusTab(t.key)}
                  className={`rounded-xl px-3.5 py-2 text-xs font-bold border transition ${
                    statusTab === t.key
                      ? "border-gold-500 bg-gold-500/15 text-gold-700 dark:text-gold-300"
                      : "border-gold-500/20 text-zinc-600 dark:text-stone-400 hover:border-gold-500/45"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {availableClasses.length > 0 && (
              <button type="button" onClick={openAddModal} className="gyan-btn-gold text-sm">
                <Plus className="h-4 w-4" />
                Add Student
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="relative sm:col-span-1">
              <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                placeholder="Search name, reg no, WhatsApp..."
                className="gyan-input pl-9 text-sm"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <select
              className="gyan-input text-sm"
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
            >
              <option value="">All Allowed Classes</option>
              {availableClasses.map((c) => (
                <option key={c} value={c}>
                  Class {c}
                </option>
              ))}
            </select>

            <select
              className="gyan-input text-sm"
              value={activeFilter}
              onChange={(e) => setActiveFilter(e.target.value)}
            >
              <option value="all">Active & Deactivated</option>
              <option value="active">Active Only</option>
              <option value="inactive">Deactivated Only</option>
            </select>
          </div>
        </div>

        {/* List Content */}
        {loading ? (
          <LoadingState label="Loading students..." />
        ) : error ? (
          <ErrorAlert message={error} onRetry={loadStudents} />
        ) : students.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No students found"
            description="Try adjusting your search or class filter, or add a new student."
          />
        ) : (
          <div className="grid grid-cols-1 gap-3">
            {students.map((s) => (
              <div
                key={s.id}
                className="gyan-card p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:border-gold-500/45 transition"
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <StudentAvatar name={s.student_name} photoUrl={s.photo_url} size="md" />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-bold text-base truncate">{s.student_name}</h3>
                      <span className="rounded-lg bg-gold-500/15 border border-gold-500/30 px-2 py-0.5 text-[11px] font-bold text-gold-700 dark:text-gold-300">
                        Class {s.class_name}
                      </span>
                      <StatusBadge status={s.approval_status} />
                      {!s.is_active && <StatusBadge status="inactive" />}
                    </div>

                    <div className="mt-1 text-xs text-zinc-600 dark:text-stone-400 flex flex-wrap gap-x-4 gap-y-1">
                      <span className="font-mono font-semibold text-gold-700 dark:text-gold-400">
                        {s.registration_no}
                      </span>
                      <span>Parent: {s.parent_name}</span>
                      <span>WhatsApp: +{s.parent_whatsapp}</span>
                      <span>School: {s.school_name}</span>
                    </div>

                    {s.approval_status === "approved" && (
                      <div className="mt-1.5 text-xs flex flex-wrap items-center gap-3">
                        {s.has_fee_plan ? (
                          <>
                            <span className="text-zinc-500 dark:text-stone-400">
                              Fees: <strong>{formatINR(s.total_fees)}</strong>
                            </span>
                            <span className="text-emerald-600 dark:text-emerald-400">
                              Paid: <strong>{formatINR(s.total_paid)}</strong>
                            </span>
                            <span
                              className={
                                s.pending_fees > 0
                                  ? "text-red-500 font-bold"
                                  : "text-emerald-500 font-bold"
                              }
                            >
                              Pending: {formatINR(s.pending_fees)}
                            </span>
                          </>
                        ) : (
                          <span className="text-amber-500 font-semibold">
                            Fee plan not configured yet
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {s.approval_status === "pending" && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleApprove(s)}
                        disabled={actionLoading}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-2 text-xs font-bold transition"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRejectTarget(s);
                          setRejectReason("");
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-red-600/90 hover:bg-red-600 text-white px-3 py-2 text-xs font-bold transition"
                      >
                        <X className="h-3.5 w-3.5" />
                        Reject
                      </button>
                    </>
                  )}

                  {s.approval_status === "approved" && (
                    <>
                      <button
                        type="button"
                        onClick={() => openReportCardModal(s)}
                        className="gyan-btn-gold text-xs py-2 px-3"
                      >
                        <Award className="h-3.5 w-3.5" />
                        Report Card &amp; WhatsApp
                      </button>

                      <Link
                        to={`/fees/student/${s.id}`}
                        className="gyan-btn-outline text-xs py-2 px-3"
                      >
                        <IndianRupee className="h-3.5 w-3.5 text-gold-500" />
                        Fees &amp; Receipts
                      </Link>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => openWhatsAppForStudent(s)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600/15 border border-emerald-500/35 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-600/25 px-3 py-2 text-xs font-bold transition"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    Send on WhatsApp
                  </button>

                  <button
                    type="button"
                    onClick={() => openEditModal(s)}
                    className="gyan-btn-outline text-xs py-2 px-3"
                    title="Edit Student"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Edit
                  </button>

                  <button
                    type="button"
                    onClick={() => setStatusTarget(s)}
                    className={`rounded-xl border px-3 py-2 text-xs font-bold transition inline-flex items-center gap-1.5 ${
                      s.is_active
                        ? "border-red-500/30 text-red-500 hover:bg-red-500/10"
                        : "border-emerald-500/30 text-emerald-500 hover:bg-emerald-500/10"
                    }`}
                    title={s.is_active ? "Deactivate Student" : "Activate Student"}
                  >
                    <Power className="h-3.5 w-3.5" />
                    {s.is_active ? "Deactivate" : "Activate"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add / Edit Student Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingStudent ? "Edit Student Profile" : "Add New Student"}
        subtitle={
          editingStudent
            ? `Updating ${editingStudent.registration_no}`
            : "Student added by admin/teacher is approved immediately."
        }
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSaveStudent} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold mb-1">Student Name *</label>
              <input
                type="text"
                required
                minLength={2}
                className="gyan-input text-sm"
                value={formState.student_name}
                onChange={(e) =>
                  setFormState({ ...formState, student_name: e.target.value })
                }
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Class *</label>
              <select
                className="gyan-input text-sm"
                value={formState.class_name}
                onChange={(e) =>
                  setFormState({ ...formState, class_name: e.target.value })
                }
              >
                {availableClasses.map((c) => (
                  <option key={c} value={c}>
                    Class {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">School Name *</label>
              <input
                type="text"
                required
                minLength={2}
                className="gyan-input text-sm"
                value={formState.school_name}
                onChange={(e) =>
                  setFormState({ ...formState, school_name: e.target.value })
                }
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Parent Name *</label>
              <input
                type="text"
                required
                minLength={2}
                className="gyan-input text-sm"
                value={formState.parent_name}
                onChange={(e) =>
                  setFormState({ ...formState, parent_name: e.target.value })
                }
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Parent WhatsApp *</label>
              <input
                type="tel"
                required
                className="gyan-input text-sm"
                value={formState.parent_whatsapp}
                onChange={(e) =>
                  setFormState({ ...formState, parent_whatsapp: e.target.value })
                }
              />
            </div>

            {!editingStudent && (
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Portal Password (Optional)
                </label>
                <input
                  type="text"
                  minLength={6}
                  placeholder="Default: gyandeep123"
                  className="gyan-input text-sm"
                  value={formState.password}
                  onChange={(e) =>
                    setFormState({ ...formState, password: e.target.value })
                  }
                />
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Address *</label>
            <textarea
              rows={2}
              required
              minLength={3}
              className="gyan-input text-sm"
              value={formState.address}
              onChange={(e) => setFormState({ ...formState, address: e.target.value })}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">
              {editingStudent ? "Update Photo (Optional)" : "Student Photo (Optional)"}
            </label>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => setPhotoFile(e.target.files?.[0] || null)}
              className="text-xs file:mr-3 file:rounded-lg file:border-0 file:bg-gold-500/20 file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-gold-600 dark:file:text-gold-300"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="gyan-btn-outline text-sm"
            >
              Cancel
            </button>
            <button type="submit" disabled={saving} className="gyan-btn-gold text-sm">
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {editingStudent ? "Save Changes" : "Create Student"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Reject Reason Modal */}
      <Modal
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title="Reject Registration"
        subtitle={rejectTarget ? `${rejectTarget.student_name} (${rejectTarget.registration_no})` : ""}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleRejectSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold mb-1.5">
              Reason (Optional)
            </label>
            <textarea
              rows={3}
              placeholder="e.g., Duplicate registration or incomplete details"
              className="gyan-input text-sm"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRejectTarget(null)}
              className="gyan-btn-outline text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={actionLoading}
              className="rounded-xl bg-red-600 hover:bg-red-700 text-white px-4 py-2 text-sm font-bold inline-flex items-center gap-2"
            >
              {actionLoading && <Loader2 className="h-4 w-4 animate-spin" />}
              Confirm Reject
            </button>
          </div>
        </form>
      </Modal>

      {/* Activate / Deactivate Confirm Dialog */}
      <ConfirmDialog
        open={Boolean(statusTarget)}
        onClose={() => setStatusTarget(null)}
        onConfirm={handleToggleActive}
        loading={actionLoading}
        danger={Boolean(statusTarget?.is_active)}
        title={statusTarget?.is_active ? "Deactivate Student?" : "Activate Student?"}
        message={
          statusTarget?.is_active
            ? `Are you sure you want to deactivate ${statusTarget?.student_name}? They will no longer be able to sign in.`
            : `Re-activate ${statusTarget?.student_name}'s student account?`
        }
        confirmLabel={statusTarget?.is_active ? "Deactivate" : "Activate"}
      />

      {/* One-Click WhatsApp Modal */}
      <WhatsAppSendModal
        open={Boolean(waStudent)}
        onClose={() => setWaStudent(null)}
        student={waStudent}
        initialTemplateKey={waInitialTemplate}
      />

      {/* Student Yearly Report Card & Send to Parents Modal */}
      <Modal
        open={Boolean(reportTarget)}
        onClose={() => setReportTarget(null)}
        title={
          reportTarget
            ? `${reportTarget.student_name} — Yearly Report Card`
            : "Yearly Report Card"
        }
        subtitle={
          reportTarget
            ? `Class ${reportTarget.class_name} • ${reportTarget.registration_no} • Parent: ${reportTarget.parent_name} (+${reportTarget.parent_whatsapp})`
            : ""
        }
        maxWidth="max-w-4xl"
      >
        {reportLoading ? (
          <LoadingState label="Generating yearly report card..." />
        ) : reportError ? (
          <ErrorAlert
            message={reportError}
            onRetry={() => reportTarget && openReportCardModal(reportTarget)}
          />
        ) : reportCard ? (
          <div className="space-y-6">
            <ReportCardAnalytics reportCard={reportCard} />

            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-gold-500/20">
              <p className="text-xs text-zinc-500 dark:text-stone-400">
                Share complete relative performance, rank &amp; subject strengths directly with parents.
              </p>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setReportTarget(null)}
                  className="gyan-btn-outline text-sm"
                >
                  Close
                </button>
                <a
                  href={buildReportCardWhatsAppUrl()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-4 py-2.5 text-sm shadow transition"
                >
                  <MessageCircle className="h-4 w-4" />
                  Send Report Card to Mummy-Papa (WhatsApp)
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>
          </div>
        ) : null}
      </Modal>
    </DashboardLayout>
  );
}
