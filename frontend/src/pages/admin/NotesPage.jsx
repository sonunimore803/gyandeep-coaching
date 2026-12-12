import { useCallback, useEffect, useState } from "react";
import {
  BookOpen,
  Download,
  ExternalLink,
  FileImage,
  FileText,
  Loader2,
  MessageCircle,
  Plus,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import { notesApi } from "../../api/endpoints";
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
import { WhatsAppDispatchDrawer } from "../../components/common/WhatsAppDispatchDrawer";
import { DashboardLayout } from "../../components/layout/DashboardLayout";

const SUBJECT_SUGGESTIONS = [
  "Mathematics",
  "Science",
  "English",
  "Hindi",
  "Social Science",
  "Sanskrit",
  "Computer",
];

function formatBytes(bytes) {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function NotesPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const availableClasses =
    user?.role === "teacher" ? user.assigned_classes || [] : ALLOWED_CLASSES;

  const [notes, setNotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [classFilter, setClassFilter] = useState("");
  const [subjectFilter, setSubjectFilter] = useState("");
  const [search, setSearch] = useState("");

  // Upload Modal
  const [uploadOpen, setUploadOpen] = useState(false);
  const [form, setForm] = useState({
    title: "",
    class_name: availableClasses[0] || "10th",
    subject: "Mathematics",
    description: "",
    notify_parents: true,
  });
  const [noteFile, setNoteFile] = useState(null);
  const [uploading, setUploading] = useState(false);

  // WhatsApp dispatch result drawer
  const [dispatchResult, setDispatchResult] = useState(null);

  // Delete confirm
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [downloadingId, setDownloadingId] = useState(null);

  const loadNotes = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = {};
      if (classFilter) params.class_name = classFilter;
      if (subjectFilter) params.subject = subjectFilter;
      if (search.trim()) params.search = search.trim();
      const data = await notesApi.list(params);
      setNotes(data);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, [classFilter, subjectFilter, search]);

  useEffect(() => {
    const t = setTimeout(loadNotes, 180);
    return () => clearTimeout(t);
  }, [loadNotes]);

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!noteFile) {
      showToast("Please select a PDF, image, or document file.", "error");
      return;
    }
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("title", form.title.trim());
      fd.append("class_name", form.class_name);
      fd.append("subject", form.subject.trim());
      if (form.description.trim()) fd.append("description", form.description.trim());
      fd.append("notify_parents", String(form.notify_parents));
      fd.append("file", noteFile);

      const res = await notesApi.upload(fd);
      showToast("Study notes uploaded successfully!", "success");
      setUploadOpen(false);
      setNoteFile(null);
      setForm({
        title: "",
        class_name: availableClasses[0] || "10th",
        subject: "Mathematics",
        description: "",
        notify_parents: true,
      });
      await loadNotes();

      if (res.whatsapp_dispatch && res.whatsapp_dispatch.total_recipients > 0) {
        setDispatchResult(res.whatsapp_dispatch);
      }
    } catch (err) {
      showToast(extractApiError(err), "error");
    } finally {
      setUploading(false);
    }
  };

  const handleOpenNote = async (note, asDownload = false) => {
    setDownloadingId(note.id);
    try {
      const blob = await notesApi.fetchFileBlob(note.id, asDownload);
      const url = URL.createObjectURL(blob);
      if (asDownload) {
        const a = document.createElement("a");
        a.href = url;
        a.download = note.file_name;
        a.click();
      } else {
        window.open(url, "_blank", "noopener,noreferrer");
      }
    } catch (err) {
      showToast(extractApiError(err), "error");
    } finally {
      setDownloadingId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await notesApi.remove(deleteTarget.id);
      showToast("Note deleted.", "info");
      setDeleteTarget(null);
      loadNotes();
    } catch (err) {
      showToast(extractApiError(err), "error");
    } finally {
      setDeleting(false);
    }
  };

  const uniqueSubjects = Array.from(
    new Set([...SUBJECT_SUGGESTIONS, ...notes.map((n) => n.subject)])
  );

  return (
    <DashboardLayout
      title="Study Notes"
      subtitle={
        user?.role === "teacher"
          ? `Upload PDF, image, or document notes for your assigned classes (${availableClasses.join(", ") || "None"})`
          : "Upload and organize class-wise and subject-wise study notes (5th to 10th)"
      }
    >
      <div className="space-y-5">
        <div className="gyan-card p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1">
            <div className="relative">
              <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                placeholder="Search note title or topic..."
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
              value={subjectFilter}
              onChange={(e) => setSubjectFilter(e.target.value)}
            >
              <option value="">All Subjects</option>
              {uniqueSubjects.map((sub) => (
                <option key={sub} value={sub}>
                  {sub}
                </option>
              ))}
            </select>
          </div>

          {availableClasses.length > 0 && (
            <button
              type="button"
              onClick={() => setUploadOpen(true)}
              className="gyan-btn-gold text-sm shrink-0"
            >
              <Plus className="h-4 w-4" />
              Upload Notes
            </button>
          )}
        </div>

        {loading ? (
          <LoadingState label="Loading study notes..." />
        ) : error ? (
          <ErrorAlert message={error} onRetry={loadNotes} />
        ) : notes.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title="No study notes yet"
            description="Upload PDF, image, or document study materials for your students."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {notes.map((n) => {
              const Icon = n.file_type === "image" ? FileImage : FileText;
              return (
                <div
                  key={n.id}
                  className="gyan-card p-5 flex flex-col justify-between gap-4 hover:border-gold-500/45 transition"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <div className="h-10 w-10 rounded-xl bg-gold-500/15 border border-gold-500/30 flex items-center justify-center shrink-0">
                          <Icon className="h-5 w-5 text-gold-600 dark:text-gold-400" />
                        </div>
                        <div>
                          <span className="rounded-md bg-gold-500/15 border border-gold-500/30 px-2 py-0.5 text-[11px] font-bold text-gold-700 dark:text-gold-300">
                            Class {n.class_name}
                          </span>
                          <span className="ml-2 text-xs font-semibold text-zinc-500 dark:text-stone-400">
                            {n.subject}
                          </span>
                        </div>
                      </div>
                      <span className="text-[11px] uppercase font-bold text-zinc-400">
                        {n.file_type}
                      </span>
                    </div>

                    <h3 className="font-bold text-base mt-3">{n.title}</h3>
                    {n.description && (
                      <p className="text-xs text-zinc-600 dark:text-stone-400 mt-1 leading-relaxed">
                        {n.description}
                      </p>
                    )}
                    <div className="mt-3 text-[11px] text-zinc-500 dark:text-stone-400 flex flex-wrap gap-x-3 gap-y-1">
                      <span>{n.file_name}</span>
                      {n.file_size > 0 && <span>({formatBytes(n.file_size)})</span>}
                      <span>• By {n.uploaded_by_name}</span>
                      <span>• {formatDate(n.created_at)}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-gold-500/15">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleOpenNote(n, false)}
                        disabled={downloadingId === n.id}
                        className="gyan-btn-outline text-xs py-1.5 px-3"
                      >
                        <ExternalLink className="h-3.5 w-3.5 text-gold-500" />
                        View
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenNote(n, true)}
                        disabled={downloadingId === n.id}
                        className="gyan-btn-gold text-xs py-1.5 px-3"
                      >
                        {downloadingId === n.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Download className="h-3.5 w-3.5" />
                        )}
                        Download
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => setDeleteTarget(n)}
                      className="rounded-xl border border-red-500/30 p-2 text-red-500 hover:bg-red-500/10 transition"
                      title="Delete Note"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Upload Note Modal */}
      <Modal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        title="Upload Study Notes"
        subtitle="PDF, Image (JPG/PNG/WEBP), or Document (DOC/DOCX/PPT/TXT)"
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleUpload} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Class *</label>
              <select
                className="gyan-input text-sm"
                value={form.class_name}
                onChange={(e) => setForm({ ...form, class_name: e.target.value })}
              >
                {availableClasses.map((c) => (
                  <option key={c} value={c}>
                    Class {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Subject *</label>
              <input
                type="text"
                required
                list="subject-options"
                className="gyan-input text-sm"
                placeholder="e.g., Mathematics"
                value={form.subject}
                onChange={(e) => setForm({ ...form, subject: e.target.value })}
              />
              <datalist id="subject-options">
                {SUBJECT_SUGGESTIONS.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Note Title *</label>
            <input
              type="text"
              required
              minLength={2}
              placeholder="e.g., Trigonometry Important Identities"
              className="gyan-input text-sm"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">
              Description (Optional)
            </label>
            <textarea
              rows={2}
              placeholder="Brief chapter summary or homework instructions"
              className="gyan-input text-sm"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1.5">
              Select File (Max 20 MB) *
            </label>
            <input
              type="file"
              required
              accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.ppt,.pptx,.txt"
              onChange={(e) => setNoteFile(e.target.files?.[0] || null)}
              className="text-xs file:mr-3 file:rounded-lg file:border-0 file:bg-gold-500/20 file:px-3 py-2 file:text-xs file:font-bold file:text-gold-600 dark:file:text-gold-300"
            />
          </div>

          <label className="flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={form.notify_parents}
              onChange={(e) =>
                setForm({ ...form, notify_parents: e.target.checked })
              }
              className="mt-0.5 rounded border-emerald-500"
            />
            <div>
              <span className="font-bold text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1">
                <MessageCircle className="h-3.5 w-3.5" />
                Notify parents on WhatsApp
              </span>
              <p className="text-zinc-600 dark:text-stone-400 mt-0.5">
                Sends note details via Meta Cloud API (or prepares instant wa.me links for Class {form.class_name} parents).
              </p>
            </div>
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setUploadOpen(false)}
              className="gyan-btn-outline text-sm"
            >
              Cancel
            </button>
            <button type="submit" disabled={uploading} className="gyan-btn-gold text-sm">
              {uploading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Upload className="h-4 w-4" />
              )}
              Upload Note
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
        title="Delete Study Note?"
        message={`Delete "${deleteTarget?.title}" for Class ${deleteTarget?.class_name}? Students will no longer be able to download it.`}
        confirmLabel="Delete"
      />

      <WhatsAppDispatchDrawer
        open={Boolean(dispatchResult)}
        onClose={() => setDispatchResult(null)}
        result={dispatchResult}
        title="Notify Parents About New Notes"
      />
    </DashboardLayout>
  );
}
