import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Clock, HelpCircle, Loader2, Plus, Send } from "lucide-react";
import { doubtsApi } from "../../api/endpoints";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { extractApiError, formatDate } from "../../utils/format";
import {
  EmptyState,
  ErrorAlert,
  LoadingState,
  Modal,
} from "../../components/common/UIPrimitives";
import { DashboardLayout } from "../../components/layout/DashboardLayout";

const SUBJECT_OPTIONS = [
  "Mathematics",
  "Science",
  "English",
  "Hindi",
  "Social Science",
  "Sanskrit",
  "Computer",
];

export function StudentDoubtsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [doubts, setDoubts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [mineOnly, setMineOnly] = useState(false);
  const [statusFilter, setStatusFilter] = useState("all");

  // Ask Doubt Modal
  const [askOpen, setAskOpen] = useState(false);
  const [form, setForm] = useState({ subject: "Mathematics", question_text: "" });
  const [submitting, setSubmitting] = useState(false);

  const loadDoubts = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = { mine_only: mineOnly };
      if (statusFilter !== "all") params.status_filter = statusFilter;
      const data = await doubtsApi.list(params);
      setDoubts(data);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, [mineOnly, statusFilter]);

  useEffect(() => {
    loadDoubts();
  }, [loadDoubts]);

  const handleAsk = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await doubtsApi.ask({
        subject: form.subject.trim(),
        question_text: form.question_text.trim(),
      });
      showToast("Your doubt has been posted for your class teacher!", "success");
      setAskOpen(false);
      setForm({ subject: "Mathematics", question_text: "" });
      loadDoubts();
    } catch (err) {
      showToast(extractApiError(err), "error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardLayout
      title="Ask Doubts / Q&A Forum"
      subtitle={`Class ${user?.class_name || ""} • Ask subject questions and read verified teacher replies`}
    >
      <div className="space-y-5">
        <div className="gyan-card p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setMineOnly(false)}
              className={`rounded-xl px-3.5 py-2 text-xs font-bold border transition ${
                !mineOnly
                  ? "border-gold-500 bg-gold-500/15 text-gold-700 dark:text-gold-300"
                  : "border-gold-500/20"
              }`}
            >
              All Class {user?.class_name} Doubts
            </button>
            <button
              type="button"
              onClick={() => setMineOnly(true)}
              className={`rounded-xl px-3.5 py-2 text-xs font-bold border transition ${
                mineOnly
                  ? "border-gold-500 bg-gold-500/15 text-gold-700 dark:text-gold-300"
                  : "border-gold-500/20"
              }`}
            >
              My Questions Only
            </button>

            <select
              className="gyan-input text-xs py-2 w-36"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="all">All Statuses</option>
              <option value="open">Pending Reply</option>
              <option value="answered">Answered</option>
            </select>
          </div>

          <button
            type="button"
            onClick={() => setAskOpen(true)}
            className="gyan-btn-gold text-sm"
          >
            <Plus className="h-4 w-4" />
            Ask a Doubt
          </button>
        </div>

        {loading ? (
          <LoadingState label="Loading Q&A doubts..." />
        ) : error ? (
          <ErrorAlert message={error} onRetry={loadDoubts} />
        ) : doubts.length === 0 ? (
          <EmptyState
            icon={HelpCircle}
            title="No doubts posted yet"
            description="Have a question about Maths, Science, or any homework problem? Click 'Ask a Doubt' to get help from your class teacher."
            action={
              <button
                type="button"
                onClick={() => setAskOpen(true)}
                className="gyan-btn-gold text-sm"
              >
                <Plus className="h-4 w-4" />
                Ask Your First Doubt
              </button>
            }
          />
        ) : (
          <div className="space-y-4">
            {doubts.map((d) => {
              const isMine = user?.student_id === d.student_id;
              return (
                <div key={d.id} className="gyan-card p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg bg-gold-500/15 border border-gold-500/30 px-2.5 py-0.5 text-xs font-bold text-gold-700 dark:text-gold-300">
                        {d.subject}
                      </span>
                      <span className="text-xs font-semibold text-zinc-600 dark:text-stone-300">
                        Asked by {isMine ? "You" : d.student_name}
                      </span>
                      <span className="text-xs text-zinc-500 dark:text-stone-400">
                        • {formatDate(d.created_at)}
                      </span>
                    </div>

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
                          Awaiting Reply
                        </>
                      )}
                    </span>
                  </div>

                  <p className="text-sm sm:text-base font-medium leading-relaxed">
                    {d.question_text}
                  </p>

                  {d.answer_text && (
                    <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 space-y-1.5">
                      <div className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                        Answer by {d.answered_by_name || "Class Teacher"}{" "}
                        {d.answered_at ? `• ${formatDate(d.answered_at)}` : ""}
                      </div>
                      <p className="text-sm text-zinc-800 dark:text-stone-200 whitespace-pre-line leading-relaxed">
                        {d.answer_text}
                      </p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Ask Doubt Modal */}
      <Modal
        open={askOpen}
        onClose={() => setAskOpen(false)}
        title="Ask a Question / Doubt"
        subtitle={`Your Class ${user?.class_name || ""} teacher will reply here`}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleAsk} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Subject *</label>
            <input
              type="text"
              required
              list="doubt-subject-list"
              className="gyan-input text-sm"
              value={form.subject}
              onChange={(e) => setForm({ ...form, subject: e.target.value })}
            />
            <datalist id="doubt-subject-list">
              {SUBJECT_OPTIONS.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Your Question / Doubt *</label>
            <textarea
              rows={5}
              required
              minLength={5}
              placeholder="Describe the chapter, question number, or concept you need help with..."
              className="gyan-input text-sm"
              value={form.question_text}
              onChange={(e) => setForm({ ...form, question_text: e.target.value })}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAskOpen(false)}
              className="gyan-btn-outline text-sm"
            >
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="gyan-btn-gold text-sm">
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              Post Question
            </button>
          </div>
        </form>
      </Modal>
    </DashboardLayout>
  );
}
