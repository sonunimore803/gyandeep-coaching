import { useCallback, useEffect, useState } from "react";
import { Award, Trophy } from "lucide-react";
import { testsApi } from "../../api/endpoints";
import { useAuth } from "../../context/AuthContext";
import { extractApiError, formatDate } from "../../utils/format";
import {
  EmptyState,
  ErrorAlert,
  LoadingState,
} from "../../components/common/UIPrimitives";
import { DashboardLayout } from "../../components/layout/DashboardLayout";

export function StudentResultsPage() {
  const { user } = useAuth();
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadResults = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await testsApi.myResults();
      setResults(data);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadResults();
  }, [loadResults]);

  return (
    <DashboardLayout
      title="My Results"
      subtitle={`Class ${user?.class_name || ""} • Your test marks, percentage, class average & rank`}
    >
      {loading ? (
        <LoadingState label="Loading your test results..." />
      ) : error ? (
        <ErrorAlert message={error} onRetry={loadResults} />
      ) : results.length === 0 ? (
        <EmptyState
          icon={Award}
          title="No graded results yet"
          description="Complete an online MCQ test or wait for your teacher to publish offline paper marks."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {results.map((r) => (
            <div
              key={r.id}
              className="gyan-card p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-lg bg-gold-500/15 border border-gold-500/30 px-2.5 py-0.5 text-xs font-bold text-gold-700 dark:text-gold-300">
                    {r.subject}
                  </span>
                  <span className="text-[11px] uppercase font-semibold text-zinc-500 dark:text-stone-400">
                    {r.test_type === "online_mcq" ? "Online MCQ" : "Offline Paper"}
                  </span>
                  {r.submitted_at && (
                    <span className="text-xs text-zinc-500 dark:text-stone-400">
                      • {formatDate(r.submitted_at)}
                    </span>
                  )}
                </div>

                <h3 className="text-lg font-bold mt-2">{r.title}</h3>
                {r.remarks && (
                  <p className="text-xs text-gold-700 dark:text-gold-300 mt-1">
                    Teacher Remark: &quot;{r.remarks}&quot;
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 sm:gap-6 text-center">
                <div className="rounded-xl bg-ivory-100/70 dark:bg-obsidian-800/70 px-4 py-2.5">
                  <div className="text-[10px] uppercase text-zinc-500 dark:text-stone-400">
                    Your Marks
                  </div>
                  <div className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400">
                    {r.marks_obtained} / {r.total_marks}
                  </div>
                </div>

                <div className="rounded-xl bg-ivory-100/70 dark:bg-obsidian-800/70 px-4 py-2.5">
                  <div className="text-[10px] uppercase text-zinc-500 dark:text-stone-400">
                    Percentage
                  </div>
                  <div className="text-lg font-extrabold">{r.percentage}%</div>
                </div>

                <div className="rounded-xl bg-ivory-100/70 dark:bg-obsidian-800/70 px-4 py-2.5">
                  <div className="text-[10px] uppercase text-zinc-500 dark:text-stone-400">
                    Class Avg
                  </div>
                  <div className="text-lg font-bold text-zinc-600 dark:text-stone-300">
                    {r.class_average ?? "—"}
                  </div>
                </div>

                <div className="rounded-xl bg-gold-500/15 border border-gold-500/35 px-4 py-2.5">
                  <div className="text-[10px] uppercase text-gold-700 dark:text-gold-300 flex items-center justify-center gap-1">
                    <Trophy className="h-3 w-3" />
                    Rank
                  </div>
                  <div className="text-lg font-extrabold text-gold-700 dark:text-gold-300">
                    {r.rank ? `#${r.rank}` : "—"}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </DashboardLayout>
  );
}
