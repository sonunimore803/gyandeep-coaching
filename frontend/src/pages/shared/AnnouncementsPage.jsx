import { useCallback, useEffect, useState } from "react";
import { AlertCircle, Loader2, Megaphone, Plus, Trash2 } from "lucide-react";
import { announcementsApi } from "../../api/endpoints";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { ALLOWED_CLASSES, extractApiError, formatDate } from "../../utils/format";
import {
  ConfirmDialog,
  EmptyState,
  ErrorAlert,
  LoadingState,
  Modal,
} from "../../components/common/UIPrimitives";
import { DashboardLayout } from "../../components/layout/DashboardLayout";

export function AnnouncementsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const isStaff = user?.role === "super_admin" || user?.role === "teacher";
  const isSuperAdmin = user?.role === "super_admin";
  const availableClasses =
    user?.role === "teacher" ? user.assigned_classes || [] : ALLOWED_CLASSES;

  const [notices, setNotices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Post Notice Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    title: "",
    body: "",
    target_class: isSuperAdmin ? "" : availableClasses[0] || "",
    priority: "normal",
  });
  const [posting, setPosting] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadNotices = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await announcementsApi.list();
      setNotices(data);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadNotices();
  }, [loadNotices]);

  const openModal = () => {
    setForm({
      title: "",
      body: "",
      target_class: isSuperAdmin ? "" : availableClasses[0] || "",
      priority: "normal",
    });
    setModalOpen(true);
  };

  const handlePost = async (e) => {
    e.preventDefault();
    setPosting(true);
    try {
      await announcementsApi.create({
        title: form.title.trim(),
        body: form.body.trim(),
        target_class: form.target_class ? form.target_class : null,
        priority: form.priority,
      });
      showToast("Announcement posted!", "success");
      setModalOpen(false);
      loadNotices();
    } catch (err) {
      showToast(extractApiError(err), "error");
    } finally {
      setPosting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await announcementsApi.remove(deleteTarget.id);
      showToast("Announcement removed.", "info");
      setDeleteTarget(null);
      loadNotices();
    } catch (err) {
      showToast(extractApiError(err), "error");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <DashboardLayout
      title="Announcements & Notices"
      subtitle={
        isSuperAdmin
          ? "Broadcast notices to everyone (all classes) or to a specific class"
          : user?.role === "teacher"
          ? `Post notices for your assigned class (${availableClasses.join(", ") || "None"})`
          : `Important coaching updates for Class ${user?.class_name || ""} & all students`
      }
    >
      <div className="space-y-5">
        {isStaff && (isSuperAdmin || availableClasses.length > 0) && (
          <div className="flex justify-end">
            <button type="button" onClick={openModal} className="gyan-btn-gold text-sm">
              <Plus className="h-4 w-4" />
              Post Announcement
            </button>
          </div>
        )}

        {loading ? (
          <LoadingState label="Loading notices..." />
        ) : error ? (
          <ErrorAlert message={error} onRetry={loadNotices} />
        ) : notices.length === 0 ? (
          <EmptyState
            icon={Megaphone}
            title="No announcements yet"
            description="Important notices from your class teacher or coaching office will appear here."
          />
        ) : (
          <div className="space-y-4">
            {notices.map((n) => {
              const canDelete =
                isSuperAdmin ||
                (user?.role === "teacher" &&
                  n.target_class &&
                  availableClasses.includes(n.target_class));

              return (
                <div
                  key={n.id}
                  className={`gyan-card p-6 ${
                    n.priority === "important" ? "border-gold-500/60" : ""
                  }`}
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        {n.priority === "important" && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-500/35 px-2.5 py-0.5 text-[11px] font-bold text-amber-600 dark:text-amber-300">
                            <AlertCircle className="h-3 w-3" />
                            Important
                          </span>
                        )}
                        <span className="rounded-lg bg-gold-500/15 border border-gold-500/30 px-2.5 py-0.5 text-[11px] font-bold text-gold-700 dark:text-gold-300">
                          {n.target_class ? `Class ${n.target_class}` : "All Classes"}
                        </span>
                        <span className="text-xs text-zinc-500 dark:text-stone-400">
                          {formatDate(n.created_at)} • By {n.author_name}
                        </span>
                      </div>

                      <h3 className="text-lg font-bold">{n.title}</h3>
                      <p className="text-sm text-zinc-700 dark:text-stone-300 whitespace-pre-line leading-relaxed">
                        {n.body}
                      </p>
                    </div>

                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(n)}
                        className="rounded-xl border border-red-500/30 p-2 text-red-500 hover:bg-red-500/10 shrink-0"
                        title="Delete Notice"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Post Announcement Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Post Announcement"
        maxWidth="max-w-lg"
      >
        <form onSubmit={handlePost} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Target Audience *</label>
              <select
                className="gyan-input text-sm"
                required={!isSuperAdmin}
                value={form.target_class}
                onChange={(e) => setForm({ ...form, target_class: e.target.value })}
              >
                {isSuperAdmin && <option value="">All Classes (Everyone)</option>}
                {availableClasses.map((c) => (
                  <option key={c} value={c}>
                    Class {c} Only
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Priority</label>
              <select
                className="gyan-input text-sm"
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value })}
              >
                <option value="normal">Normal Notice</option>
                <option value="important">Important / Urgent</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Title *</label>
            <input
              type="text"
              required
              minLength={3}
              placeholder="e.g., Holiday Notice or Extra Revision Class"
              className="gyan-input text-sm"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Message *</label>
            <textarea
              rows={5}
              required
              minLength={5}
              placeholder="Write clear notice details for students and parents..."
              className="gyan-input text-sm"
              value={form.body}
              onChange={(e) => setForm({ ...form, body: e.target.value })}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="gyan-btn-outline text-sm"
            >
              Cancel
            </button>
            <button type="submit" disabled={posting} className="gyan-btn-gold text-sm">
              {posting && <Loader2 className="h-4 w-4 animate-spin" />}
              Publish Notice
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        danger
        title="Delete Notice?"
        message={`Delete "${deleteTarget?.title}"?`}
        confirmLabel="Delete"
      />
    </DashboardLayout>
  );
}
