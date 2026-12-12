import { useCallback, useEffect, useState } from "react";
import {
  BookOpen,
  Download,
  ExternalLink,
  FileImage,
  FileText,
  Loader2,
  Search,
} from "lucide-react";
import { notesApi } from "../../api/endpoints";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { extractApiError, formatDate } from "../../utils/format";
import {
  EmptyState,
  ErrorAlert,
  LoadingState,
} from "../../components/common/UIPrimitives";
import { DashboardLayout } from "../../components/layout/DashboardLayout";

export function StudentNotesPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [notes, setNotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [subjectFilter, setSubjectFilter] = useState("");
  const [search, setSearch] = useState("");
  const [downloadingId, setDownloadingId] = useState(null);

  const loadNotes = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await notesApi.list();
      setNotes(data);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadNotes();
  }, [loadNotes]);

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

  const subjects = Array.from(new Set(notes.map((n) => n.subject))).sort();
  const filtered = notes.filter((n) => {
    if (subjectFilter && n.subject !== subjectFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        n.title.toLowerCase().includes(q) ||
        (n.description || "").toLowerCase().includes(q) ||
        n.subject.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <DashboardLayout
      title="My Notes"
      subtitle={`Class ${user?.class_name || ""} Study Materials • View & Download`}
    >
      <div className="space-y-5">
        <div className="gyan-card p-4 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              placeholder="Search notes by title or chapter..."
              className="gyan-input pl-9 text-sm"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <select
            className="gyan-input text-sm sm:w-56"
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
          >
            <option value="">All Subjects</option>
            {subjects.map((sub) => (
              <option key={sub} value={sub}>
                {sub}
              </option>
            ))}
          </select>
        </div>

        {subjects.length > 0 && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSubjectFilter("")}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-bold border transition ${
                subjectFilter === ""
                  ? "border-gold-500 bg-gold-500/15 text-gold-700 dark:text-gold-300"
                  : "border-gold-500/20"
              }`}
            >
              All ({notes.length})
            </button>
            {subjects.map((sub) => (
              <button
                key={sub}
                type="button"
                onClick={() => setSubjectFilter(sub)}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-bold border transition ${
                  subjectFilter === sub
                    ? "border-gold-500 bg-gold-500/15 text-gold-700 dark:text-gold-300"
                    : "border-gold-500/20"
                }`}
              >
                {sub}
              </button>
            ))}
          </div>
        )}

        {loading ? (
          <LoadingState label="Loading your class notes..." />
        ) : error ? (
          <ErrorAlert message={error} onRetry={loadNotes} />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title="No notes found"
            description="Your class teacher hasn't uploaded notes matching this filter yet."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filtered.map((n) => {
              const Icon = n.file_type === "image" ? FileImage : FileText;
              return (
                <div
                  key={n.id}
                  className="gyan-card p-5 flex flex-col justify-between gap-4 hover:border-gold-500/45 transition"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-lg bg-gold-500/15 border border-gold-500/30 px-2.5 py-0.5 text-xs font-bold text-gold-700 dark:text-gold-300">
                        {n.subject}
                      </span>
                      <span className="text-[11px] uppercase font-semibold text-zinc-500 dark:text-stone-400">
                        {n.file_type}
                      </span>
                    </div>

                    <div className="flex items-start gap-3 mt-3">
                      <Icon className="h-5 w-5 text-gold-500 shrink-0 mt-0.5" />
                      <div>
                        <h3 className="font-bold text-base">{n.title}</h3>
                        {n.description && (
                          <p className="text-xs text-zinc-600 dark:text-stone-400 mt-1 leading-relaxed">
                            {n.description}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="mt-3 text-[11px] text-zinc-500 dark:text-stone-400">
                      Uploaded by {n.uploaded_by_name} • {formatDate(n.created_at)}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-3 border-t border-gold-500/15">
                    <button
                      type="button"
                      onClick={() => handleOpenNote(n, false)}
                      disabled={downloadingId === n.id}
                      className="gyan-btn-outline text-xs py-2 px-3.5 flex-1"
                    >
                      <ExternalLink className="h-3.5 w-3.5 text-gold-500" />
                      View
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenNote(n, true)}
                      disabled={downloadingId === n.id}
                      className="gyan-btn-gold text-xs py-2 px-3.5 flex-1"
                    >
                      {downloadingId === n.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Download className="h-3.5 w-3.5" />
                      )}
                      Download
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
