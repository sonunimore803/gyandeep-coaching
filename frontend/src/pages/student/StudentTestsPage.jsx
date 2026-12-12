import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Award,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  PlayCircle,
} from "lucide-react";
import { testsApi } from "../../api/endpoints";
import { useAuth } from "../../context/AuthContext";
import { extractApiError } from "../../utils/format";
import {
  EmptyState,
  ErrorAlert,
  LoadingState,
} from "../../components/common/UIPrimitives";
import { DashboardLayout } from "../../components/layout/DashboardLayout";

export function StudentTestsPage() {
  const { user } = useAuth();
  const [tests, setTests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadTests = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await testsApi.myTests();
      setTests(data);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTests();
  }, [loadTests]);

  return (
    <DashboardLayout
      title="My Tests"
      subtitle={`Class ${user?.class_name || ""} • Attempt online MCQ tests and track offline exams`}
    >
      {loading ? (
        <LoadingState label="Loading your tests..." />
      ) : error ? (
        <ErrorAlert message={error} onRetry={loadTests} />
      ) : tests.length === 0 ? (
        <EmptyState
          icon={ClipboardCheck}
          title="No tests scheduled yet"
          description="Published MCQ tests and offline tests for your class will appear here."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {tests.map((t) => {
            const isOnline = t.test_type === "online_mcq";
            const isCompleted =
              t.attempt_status === "submitted" ||
              t.attempt_status === "auto_submitted" ||
              t.attempt_status === "graded";

            return (
              <div
                key={t.id}
                className="gyan-card p-6 flex flex-col justify-between gap-4 hover:border-gold-500/45 transition"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded-lg bg-gold-500/15 border border-gold-500/30 px-2.5 py-0.5 text-xs font-bold text-gold-700 dark:text-gold-300">
                      {t.subject}
                    </span>
                    <span className="text-[11px] font-bold uppercase text-zinc-500 dark:text-stone-400">
                      {isOnline ? "Online MCQ" : "Offline Paper"}
                    </span>
                  </div>

                  <h3 className="text-lg font-bold mt-3">{t.title}</h3>

                  <div className="mt-2 text-xs text-zinc-600 dark:text-stone-400 flex flex-wrap gap-x-4 gap-y-1">
                    <span>Total Marks: <strong>{t.total_marks}</strong></span>
                    {isOnline && (
                      <>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5 text-gold-500" />
                          {t.duration_minutes} mins
                        </span>
                        <span>{t.question_count} questions</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="pt-3 border-t border-gold-500/15 flex items-center justify-between gap-3">
                  {isCompleted ? (
                    <>
                      <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="h-4 w-4" />
                        Scored {t.marks_obtained} / {t.total_marks}
                        {t.rank && ` (Rank #${t.rank})`}
                      </div>
                      <Link
                        to="/my-results"
                        className="gyan-btn-outline text-xs py-1.5 px-3"
                      >
                        <Award className="h-3.5 w-3.5 text-gold-500" />
                        View Result
                      </Link>
                    </>
                  ) : isOnline ? (
                    <>
                      <span className="text-xs text-amber-500 font-semibold">
                        {t.attempt_status === "in_progress"
                          ? "Attempt In Progress"
                          : "Ready to Attempt"}
                      </span>
                      <Link
                        to={`/tests/${t.id}/attempt`}
                        className="gyan-btn-gold text-xs py-2 px-4"
                      >
                        <PlayCircle className="h-4 w-4" />
                        {t.attempt_status === "in_progress" ? "Resume Test" : "Start Test"}
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </>
                  ) : (
                    <span className="text-xs text-zinc-500 dark:text-stone-400">
                      Offline exam • Marks will be updated by your teacher
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </DashboardLayout>
  );
}
