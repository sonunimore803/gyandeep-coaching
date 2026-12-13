import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Clock, HelpCircle, Loader2, MessageSquareReply, Send } from "lucide-react";
import { doubtsApi } from "../../api/endpoints";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { ALLOWED_CLASSES, extractApiError, formatDate } from "../../utils/format";
import {
  EmptyState,
  ErrorAlert,
  LoadingState,
  Modal,
} from "../../components/common/UIPrimitives";
import { DashboardLayout } from "../../components/layout/DashboardLayout";

export function StaffDoubtsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const availableClasses =
    user?.role === "teacher" ? user.assigned_classes || [] : ALLOWED_CLASSES;

  const [doubts, setDoubts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [classFilter, setClassFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  // Answer Modal
  const [replyTarget, setReplyTarget] = useState(null);
  const [answerText, setAnswerText] = useState("");
  const [saving, setSaving] = useState(false);

  const loadDoubts = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = {};
      if (classFilter) params.class_name = classFilter;
      if (statusFilter !== "all") params.status_filter = statusFilter;
      const data = await doubtsApi.list(params);
      setDoubts(data);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, [classFilter, statusFilter]);

  useEffect(() => {
    loadDoubts();
  }, [loadDoubts]);

  const openReply = (d) => {
    setReplyTarget(d);
    setAnswerText(d.answer_text || "");
  };

  const handleReplySubmit = async (e) => {
    e.preventDefault();
    if (!replyTarget) return;
    setSaving(true);
    try {
      await doubtsApi.answer(replyTarget.id, answerText.trim());
      showToast("Answer published to student Q&A forum!", "success");
      setReplyTarget(null);
      setAnswerText("");
      loadDoubts();
    } catch (err) {
      showToast(extractApiError(err), "error");
    } finally {
      setSaving(false);
    }
  };

  const openCount = doubts.filter((d) => d.status === "open").length;

  return (
    <DashboardLayout
      title="Student Doubts & Q&A"
      subtitle={
        user?.role === "teacher"
          ? `Answer student questions for your assigned classes (${availableClasses.join(", ") || "None"})`
          : "View and answer student questions across all classes (5th–10th)"
      }
    >
      <div className="space-y-5">
        <div className="gyan-card p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {[
              { key: "all", label: `All (${doubts.length})` },
              { key: "open", label: `Open Questions (${openCount})` },
              { key: "answered", label: "Answered" },
            ].map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setStatusFilter(t.key)}
                className={`rounded-xl px-3.5 py-2 text-xs font-bold border transition ${
                  statusFilter === t.key
                    ? "border-gold-500 bg-gold-500/15 text-gold-700 dark:text-gold-300"
                    : "border-gold-500/20"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <select
            className="gyan-input text-sm w-48"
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
        </div>

        {loading ? (
          <LoadingState label="Loading student doubts..." />
        ) : error ? (
          <ErrorAlert message={error} onRetry={loadDoubts} />
        ) : doubts.length === 0 ? (
          <EmptyState
            icon={HelpCircle}
            title="No student doubts found"
            description="Student questions matching your filter will appear here."
          />
        ) : (
          <div className="space-y-4">
            {doubts.map((d) => (
              <div key={d.id} className="gyan-card p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-lg bg-gold-500/15 border border-gold-500/30 px-2.5 py-0.5 text-xs font-bold text-gold-700 dark:text-gold-300">
                      Class {d.class_name}
                    </span>
                    <span className="rounded-lg bg-ivory-100 dark:bg-obsidian-800 px-2.5 py-0.5 text-xs font-semibold">
                      {d.subject}
                    </span>
                    <span className="text-xs font-bold">{d.student_name}</span>
                    <span className="text-xs text-zinc-500 dark:text-stone-400">
                      • {formatDate(d.created_at)}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold border ${
                        d.status === "answered"
                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                          : "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30"
                      }`}
                    >
                      {d.status === "answered" ? (
                        <>
                          <CheckCircle2 className="h-3 w-3" />
                          Answered
                        </>
                      ) : (
                        <>
                          <Clock className="h-3 w-3" />
                          Open
                        </>
                      )}
                    </span>

                    <button
                      type="button"
                      onClick={() => openReply(d)}
                      className={
                        d.status === "answered"
                          ? "gyan-btn-outline text-xs py-1.5 px-3"
                          : "gyan-btn-gold text-xs py-1.5 px-3"
                      }
                    >
                      <MessageSquareReply className="h-3.5 w-3.5" />
                      {d.status === "answered" ? "Edit Answer" : "Reply"}
                    </button>
                  </div>
                </div>

                <p className="text-sm sm:text-base font-medium leading-relaxed">
                  {d.question_text}
                </p>

                {d.answer_text && (
                  <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 space-y-1">
                    <div className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                      Replied by {d.answered_by_name}{" "}
                      {d.answered_at ? `• ${formatDate(d.answered_at)}` : ""}
                    </div>
                    <p className="text-sm text-zinc-800 dark:text-stone-200 whitespace-pre-line leading-relaxed">
                      {d.answer_text}
                    </p>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Reply Modal */}
      <Modal
        open={Boolean(replyTarget)}
        onClose={() => setReplyTarget(null)}
        title="Reply to Student Doubt"
        subtitle={
          replyTarget
            ? `${replyTarget.student_name} • Class ${replyTarget.class_name} (${replyTarget.subject})`
            : ""
        }
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleReplySubmit} className="space-y-4">
          {replyTarget && (
            <div className="rounded-xl border border-gold-500/20 bg-ivory-100/60 dark:bg-obsidian-800/70 p-3.5 text-sm">
              <div className="text-[11px] font-bold uppercase text-gold-600 dark:text-gold-400 mb-1">
                Student Question
              </div>
              <p className="leading-relaxed">{replyTarget.question_text}</p>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold mb-1.5">Your Answer *</label>
            <textarea
              rows={5}
              required
              minLength={2}
              placeholder="Write a clear explanation for the student..."
              className="gyan-input text-sm"
              value={answerText}
              onChange={(e) => setAnswerText(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setReplyTarget(null)}
              className="gyan-btn-outline text-sm"
            >
              Cancel
            </button>
            <button type="submit" disabled={saving} className="gyan-btn-gold text-sm">
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              Save Answer
            </button>
          </div>
        </form>
      </Modal>
    </DashboardLayout>
  );
}
