import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Clock,
  Loader2,
  Send,
} from "lucide-react";
import { testsApi } from "../../api/endpoints";
import { useToast } from "../../context/ToastContext";
import { extractApiError } from "../../utils/format";
import {
  ConfirmDialog,
  ErrorAlert,
  LoadingState,
} from "../../components/common/UIPrimitives";
import { DashboardLayout } from "../../components/layout/DashboardLayout";

function formatTimer(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function TakeTestPage() {
  const { id } = useParams();
  const { showToast } = useToast();

  const [testSession, setTestSession] = useState(null);
  const [answers, setAnswers] = useState({});
  const [remaining, setRemaining] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [result, setResult] = useState(null);

  const answersRef = useRef({});
  const submittedOnceRef = useRef(false);

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  useEffect(() => {
    let cancelled = false;
    const initAttempt = async () => {
      setLoading(true);
      setError("");
      try {
        const data = await testsApi.start(id);
        if (!cancelled) {
          setTestSession(data);
          setAnswers(data.saved_answers || {});
          setRemaining(data.remaining_seconds);
        }
      } catch (err) {
        if (!cancelled) setError(extractApiError(err));
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    initAttempt();
    return () => {
      cancelled = true;
    };
  }, [id]);

  const handleSubmit = useCallback(
    async (isAuto = false) => {
      if (submittedOnceRef.current) return;
      submittedOnceRef.current = true;
      setSubmitting(true);
      setConfirmOpen(false);
      try {
        const res = await testsApi.submit(id, {
          answers: answersRef.current,
          auto_submitted: isAuto,
        });
        setResult(res);
        showToast(
          isAuto
            ? "Time over! Your test was auto-submitted and graded."
            : "Test submitted and graded!",
          "success"
        );
      } catch (err) {
        submittedOnceRef.current = false;
        showToast(extractApiError(err), "error");
      } finally {
        setSubmitting(false);
      }
    },
    [id, showToast]
  );

  // Live countdown timer with automatic submit at 00:00
  useEffect(() => {
    if (!testSession || result) return;
    const timer = setInterval(() => {
      setRemaining((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          handleSubmit(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [testSession, result, handleSubmit]);

  const selectAnswer = (questionId, option) => {
    setAnswers((prev) => ({ ...prev, [String(questionId)]: option }));
  };

  const answeredCount = Object.keys(answers).length;

  return (
    <DashboardLayout
      title={testSession ? testSession.title : "Online MCQ Test"}
      subtitle={
        testSession
          ? `Class ${testSession.class_name} • ${testSession.subject} • ${testSession.total_marks} Marks`
          : "Attempt Quiz"
      }
    >
      {loading ? (
        <LoadingState label="Starting your test session..." />
      ) : error ? (
        <div className="space-y-4">
          <ErrorAlert message={error} />
          <Link to="/my-tests" className="gyan-btn-gold text-sm inline-flex">
            Back to My Tests
          </Link>
        </div>
      ) : result ? (
        <div className="max-w-xl mx-auto gyan-card p-8 text-center border-gold-500/40">
          <div className="h-16 w-16 rounded-full bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center mx-auto mb-4">
            <CheckCircle2 className="h-8 w-8 text-emerald-500" />
          </div>
          <h2 className="font-display text-2xl font-bold text-gold-600 dark:text-gold-400">
            {result.status === "auto_submitted" ? "Time Up — Auto-Submitted!" : "Test Completed!"}
          </h2>
          <p className="text-sm text-zinc-500 dark:text-stone-400 mt-1">
            {result.title}
          </p>

          <div className="mt-6 rounded-2xl border border-gold-500/30 bg-gold-500/10 p-6 grid grid-cols-2 gap-4 text-center">
            <div>
              <div className="text-xs uppercase text-zinc-500 dark:text-stone-400">
                Marks Scored
              </div>
              <div className="text-3xl font-extrabold text-gold-600 dark:text-gold-300 mt-1">
                {result.marks_obtained} / {result.total_marks}
              </div>
            </div>
            <div>
              <div className="text-xs uppercase text-zinc-500 dark:text-stone-400">
                Percentage
              </div>
              <div className="text-3xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">
                {result.percentage}%
              </div>
            </div>
            <div>
              <div className="text-xs text-zinc-500 dark:text-stone-400">Correct</div>
              <div className="font-bold text-emerald-500">{result.correct_count}</div>
            </div>
            <div>
              <div className="text-xs text-zinc-500 dark:text-stone-400">Wrong</div>
              <div className="font-bold text-red-500">{result.wrong_count}</div>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link to="/my-results" className="gyan-btn-gold text-sm">
              <Award className="h-4 w-4" />
              View All Results &amp; Rank
            </Link>
            <Link to="/my-tests" className="gyan-btn-outline text-sm">
              Back to My Tests
            </Link>
          </div>
        </div>
      ) : testSession ? (
        <div className="space-y-6">
          {/* Sticky Timer Bar */}
          <div className="sticky top-16 z-20 gyan-card p-4 border-gold-500/40 shadow-lg flex flex-wrap items-center justify-between gap-4">
            <div className="text-xs sm:text-sm">
              Answered:{" "}
              <strong className="text-gold-600 dark:text-gold-400">
                {answeredCount} / {testSession.questions.length}
              </strong>
              <span className="hidden sm:inline text-zinc-500 dark:text-stone-400 ml-3">
                • {testSession.marks_per_question} mark(s) per question
              </span>
            </div>

            <div className="flex items-center gap-3">
              <div
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 font-mono text-base font-extrabold border ${
                  remaining <= 60
                    ? "bg-red-500/15 border-red-500/45 text-red-500 animate-pulse"
                    : "bg-obsidian-950 border-gold-500/40 text-gold-400"
                }`}
              >
                <Clock className="h-4 w-4" />
                {formatTimer(remaining)}
              </div>

              <button
                type="button"
                disabled={submitting}
                onClick={() => setConfirmOpen(true)}
                className="gyan-btn-gold text-xs sm:text-sm"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                Submit Test
              </button>
            </div>
          </div>

          {remaining <= 60 && (
            <div className="rounded-xl border border-red-500/35 bg-red-500/10 px-4 py-2.5 text-xs font-semibold text-red-500 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              Less than 1 minute left! The test will auto-submit automatically when the timer reaches 00:00.
            </div>
          )}

          {/* Questions List */}
          <div className="space-y-4">
            {testSession.questions.map((q) => {
              const selected = answers[String(q.id)];
              return (
                <div key={q.id} className="gyan-card p-5 sm:p-6 space-y-4">
                  <div className="flex items-start gap-3">
                    <span className="rounded-lg bg-gold-500/15 border border-gold-500/30 px-2.5 py-1 text-xs font-bold text-gold-700 dark:text-gold-300 shrink-0">
                      Q{q.order_index}
                    </span>
                    <p className="font-semibold text-sm sm:text-base leading-relaxed">
                      {q.question_text}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pl-0 sm:pl-10">
                    {["A", "B", "C", "D"].map((opt) => {
                      const text = q[`option_${opt.toLowerCase()}`];
                      const isChosen = selected === opt;
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => selectAnswer(q.id, opt)}
                          className={`text-left rounded-xl border p-3.5 text-sm transition flex items-start gap-3 ${
                            isChosen
                              ? "border-gold-500 bg-gold-500/15 font-semibold"
                              : "border-gold-500/20 hover:border-gold-500/45"
                          }`}
                        >
                          <span
                            className={`h-6 w-6 rounded-full text-xs font-bold flex items-center justify-center shrink-0 border ${
                              isChosen
                                ? "bg-gold-500 text-obsidian-950 border-gold-400"
                                : "border-gold-500/35 text-gold-600 dark:text-gold-400"
                            }`}
                          >
                            {opt}
                          </span>
                          <span className="leading-snug">{text}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={() => handleSubmit(false)}
        loading={submitting}
        title="Submit Online Test?"
        message={`You have answered ${answeredCount} out of ${
          testSession?.questions?.length || 0
        } questions. Once submitted, your score will be auto-graded immediately.`}
        confirmLabel="Submit Now"
      />
    </DashboardLayout>
  );
}
