import { useCallback, useEffect, useState } from "react";
import {
  Edit3,
  Loader2,
  Plus,
  Save,
  ShieldCheck,
  Trash2,
  UserCheck,
} from "lucide-react";
import { teachersApi } from "../../api/endpoints";
import { useToast } from "../../context/ToastContext";
import { ALLOWED_CLASSES, extractApiError } from "../../utils/format";
import {
  ConfirmDialog,
  ErrorAlert,
  LoadingState,
  Modal,
  StatusBadge,
} from "../../components/common/UIPrimitives";
import { DashboardLayout } from "../../components/layout/DashboardLayout";

export function TeachersPage() {
  const { showToast } = useToast();
  const [teachers, setTeachers] = useState([]);
  const [classMap, setClassMap] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [savingMap, setSavingMap] = useState(false);

  // Create / Edit Teacher Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({
    full_name: "",
    email: "",
    phone: "",
    password: "",
    title_prefix: "Sir",
    is_active: true,
    assigned_classes: [],
    reassign_conflicts: false,
  });
  const [savingTeacher, setSavingTeacher] = useState(false);

  // Delete Teacher Confirm
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [tList, cMap] = await Promise.all([
        teachersApi.list(),
        teachersApi.getClassMap(),
      ]);
      setTeachers(tList);
      setClassMap(cMap);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleClassOwnerChange = (className, teacherIdStr) => {
    const teacherId = teacherIdStr ? Number(teacherIdStr) : null;
    setClassMap((prev) =>
      prev.map((entry) =>
        entry.class_name === className ? { ...entry, teacher_id: teacherId } : entry
      )
    );
  };

  const handleSaveClassMap = async () => {
    setSavingMap(true);
    try {
      const updated = await teachersApi.saveClassMap(
        classMap.map((c) => ({ class_name: c.class_name, teacher_id: c.teacher_id }))
      );
      setClassMap(updated);
      const tList = await teachersApi.list();
      setTeachers(tList);
      showToast("Class teacher allocation saved!", "success");
    } catch (err) {
      showToast(extractApiError(err), "error");
    } finally {
      setSavingMap(false);
    }
  };

  const openAddTeacher = () => {
    setEditing(null);
    setForm({
      full_name: "",
      email: "",
      phone: "",
      password: "",
      title_prefix: "Sir",
      is_active: true,
      assigned_classes: [],
      reassign_conflicts: false,
    });
    setModalOpen(true);
  };

  const openEditTeacher = (t) => {
    setEditing(t);
    setForm({
      full_name: t.full_name,
      email: t.email || "",
      phone: t.phone || "",
      password: "",
      title_prefix: t.title_prefix || "Sir",
      is_active: t.is_active,
      assigned_classes: t.assigned_classes || [],
      reassign_conflicts: false,
    });
    setModalOpen(true);
  };

  const toggleClassChip = (clsName) => {
    setForm((prev) => {
      const exists = prev.assigned_classes.includes(clsName);
      return {
        ...prev,
        assigned_classes: exists
          ? prev.assigned_classes.filter((c) => c !== clsName)
          : [...prev.assigned_classes, clsName],
      };
    });
  };

  const handleSaveTeacher = async (e) => {
    e.preventDefault();
    setSavingTeacher(true);
    try {
      if (editing) {
        const payload = {
          full_name: form.full_name.trim(),
          email: form.email.trim(),
          phone: form.phone.trim(),
          title_prefix: form.title_prefix,
          is_active: form.is_active,
          assigned_classes: form.assigned_classes,
          reassign_conflicts: form.reassign_conflicts,
        };
        if (form.password.trim()) payload.password = form.password.trim();
        await teachersApi.update(editing.id, payload);
        showToast("Teacher account updated!", "success");
      } else {
        await teachersApi.create({
          full_name: form.full_name.trim(),
          email: form.email.trim(),
          phone: form.phone.trim(),
          password: form.password,
          title_prefix: form.title_prefix,
          assigned_classes: form.assigned_classes,
          reassign_conflicts: form.reassign_conflicts,
        });
        showToast("Teacher account created!", "success");
      }
      setModalOpen(false);
      loadData();
    } catch (err) {
      showToast(extractApiError(err), "error");
    } finally {
      setSavingTeacher(false);
    }
  };

  const handleDeleteTeacher = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await teachersApi.remove(deleteTarget.id);
      showToast(`Removed teacher ${deleteTarget.full_name}.`, "success");
      setDeleteTarget(null);
      loadData();
    } catch (err) {
      showToast(extractApiError(err), "error");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <DashboardLayout
      title="Teachers & Class Allocation"
      subtitle="Super Admin control: add, edit, or remove Sir/Mam accounts and enforce 1 teacher per class (5th–10th)"
    >
      {loading ? (
        <LoadingState label="Loading teachers and class map..." />
      ) : error ? (
        <ErrorAlert message={error} onRetry={loadData} />
      ) : (
        <div className="space-y-6">
          {/* Class-to-Teacher Matrix */}
          <div className="gyan-card p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-gold-500/20">
              <div>
                <h2 className="font-bold text-base flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-gold-500" />
                  Single-Teacher Class Ownership (5th to 10th)
                </h2>
                <p className="text-xs text-zinc-500 dark:text-stone-400 mt-0.5">
                  Each class can be assigned to strictly ONE teacher. Enforced at database and API levels.
                </p>
              </div>
              <button
                type="button"
                onClick={handleSaveClassMap}
                disabled={savingMap}
                className="gyan-btn-gold text-xs shrink-0"
              >
                {savingMap ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                Save Class Allocation
              </button>
            </div>

            <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {classMap.map((entry) => (
                <div
                  key={entry.class_name}
                  className="rounded-xl border border-gold-500/25 bg-ivory-100/60 dark:bg-obsidian-800/70 p-4"
                >
                  <label className="block text-xs font-bold uppercase tracking-wider text-gold-600 dark:text-gold-400 mb-2">
                    Class {entry.class_name}
                  </label>
                  <select
                    className="gyan-input text-sm"
                    value={entry.teacher_id || ""}
                    onChange={(e) =>
                      handleClassOwnerChange(entry.class_name, e.target.value)
                    }
                  >
                    <option value="">-- Unassigned --</option>
                    {teachers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.full_name} ({t.title_prefix}) {!t.is_active ? "[Inactive]" : ""}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </div>

          {/* Teachers List */}
          <div className="gyan-card p-6">
            <div className="flex items-center justify-between gap-4 pb-4 border-b border-gold-500/20">
              <div>
                <h2 className="font-bold text-base flex items-center gap-2">
                  <UserCheck className="h-5 w-5 text-gold-500" />
                  Teacher Accounts ({teachers.length})
                </h2>
              </div>
              <button type="button" onClick={openAddTeacher} className="gyan-btn-gold text-xs">
                <Plus className="h-4 w-4" />
                Add Teacher
              </button>
            </div>

            {teachers.length === 0 ? (
              <p className="text-sm text-center py-8 text-zinc-500 dark:text-stone-400">
                No teachers added yet. Click &quot;Add Teacher&quot; to create one.
              </p>
            ) : (
              <div className="mt-4 divide-y divide-gold-500/15">
                {teachers.map((t) => (
                  <div
                    key={t.id}
                    className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-bold text-base">
                          {t.full_name} ({t.title_prefix || "Teacher"})
                        </h3>
                        <StatusBadge status={t.is_active ? "active" : "inactive"} />
                      </div>
                      <div className="text-xs text-zinc-500 dark:text-stone-400 mt-1 flex flex-wrap gap-x-4 gap-y-1">
                        <span>{t.email}</span>
                        <span>+{t.phone}</span>
                        <span>{t.student_count} active students</span>
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {t.assigned_classes.length > 0 ? (
                          t.assigned_classes.map((c) => (
                            <span
                              key={c}
                              className="rounded-lg bg-gold-500/15 border border-gold-500/30 px-2.5 py-0.5 text-xs font-bold text-gold-700 dark:text-gold-300"
                            >
                              Class {c}
                            </span>
                          ))
                        ) : (
                          <span className="text-xs text-amber-500">No classes assigned</span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 self-start sm:self-center">
                      <button
                        type="button"
                        onClick={() => openEditTeacher(t)}
                        className="gyan-btn-outline text-xs py-2 px-3.5"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(t)}
                        className="rounded-xl border border-red-500/30 px-3 py-2 text-xs font-bold text-red-500 hover:bg-red-500/10 inline-flex items-center gap-1.5 transition"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Add / Edit Teacher Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "Edit Teacher Account" : "Create Teacher Account"}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleSaveTeacher} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Full Name *</label>
              <input
                type="text"
                required
                className="gyan-input text-sm"
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Title (Sir / Mam) *</label>
              <select
                className="gyan-input text-sm"
                value={form.title_prefix}
                onChange={(e) => setForm({ ...form, title_prefix: e.target.value })}
              >
                <option value="Sir">Sir</option>
                <option value="Mam">Mam</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Email *</label>
              <input
                type="email"
                required
                className="gyan-input text-sm"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Phone *</label>
              <input
                type="tel"
                required
                className="gyan-input text-sm"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">
              {editing ? "Reset Password (leave blank to keep current)" : "Password *"}
            </label>
            <input
              type="password"
              required={!editing}
              minLength={6}
              className="gyan-input text-sm"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-2">
              Assign Classes (5th to 10th)
            </label>
            <div className="flex flex-wrap gap-2">
              {ALLOWED_CLASSES.map((c) => {
                const selected = form.assigned_classes.includes(c);
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => toggleClassChip(c)}
                    className={`rounded-xl px-3.5 py-2 text-xs font-bold border transition ${
                      selected
                        ? "border-gold-500 bg-gold-500/20 text-gold-700 dark:text-gold-300"
                        : "border-gold-500/20 hover:border-gold-500/50"
                    }`}
                  >
                    Class {c}
                  </button>
                );
              })}
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={form.reassign_conflicts}
              onChange={(e) =>
                setForm({ ...form, reassign_conflicts: e.target.checked })
              }
              className="rounded border-gold-500"
            />
            <span>Reassign selected classes if currently assigned to another teacher</span>
          </label>

          {editing && (
            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                className="rounded border-gold-500"
              />
              <span>Teacher Account Active</span>
            </label>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="gyan-btn-outline text-sm"
            >
              Cancel
            </button>
            <button type="submit" disabled={savingTeacher} className="gyan-btn-gold text-sm">
              {savingTeacher && <Loader2 className="h-4 w-4 animate-spin" />}
              {editing ? "Update Teacher" : "Create Teacher"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Teacher Confirm */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteTeacher}
        loading={deleting}
        danger
        title="Remove Teacher Account?"
        message={`Are you sure you want to remove ${deleteTarget?.full_name}? Their assigned classes will become unassigned until reassigned to another teacher. Existing students, notes, and tests will remain intact.`}
        confirmLabel="Remove Teacher"
      />
    </DashboardLayout>
  );
}
