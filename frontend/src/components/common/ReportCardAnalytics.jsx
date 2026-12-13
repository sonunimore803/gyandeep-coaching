import { useState } from "react";
import {
  AlertCircle,
  BarChart3,
  CheckCircle2,
  TrendingDown,
  TrendingUp,
  Trophy,
} from "lucide-react";
import { formatDate } from "../../utils/format";

function formatDiffText(diff) {
  const rounded = Math.round(Number(diff || 0) * 10) / 10;
  if (rounded > 0) return `+${rounded} Marks Ahead of Class Avg`;
  if (rounded < 0) return `${rounded} Marks Below Class Avg`;
  return "On Par with Class Avg";
}

export function ReportCardAnalytics({ reportCard }) {
  const [period, setPeriod] = useState("yearly");

  if (!reportCard) return null;

  if (reportCard.total_tests_taken === 0) {
    return (
      <div className="gyan-card p-8 text-center">
        <BarChart3 className="h-8 w-8 text-gold-500 mx-auto mb-3" />
        <h3 className="font-bold text-base">No Graded Tests Yet</h3>
        <p className="text-xs text-zinc-500 dark:text-stone-400 mt-1">
          Relative performance vs Class Average, Class Rank, and Subject-Wise Strength Analysis will appear here once tests are attempted or graded.
        </p>
      </div>
    );
  }

  const graphPoints =
    period === "weekly"
      ? reportCard.weekly_graph
      : period === "monthly"
      ? reportCard.monthly_graph
      : reportCard.yearly_graph;

  const maxGraphVal = Math.max(
    ...graphPoints.flatMap((p) => [p.your_marks, p.class_avg]),
    1
  );

  const relDiff = reportCard.relative_diff_vs_class_avg;
  const isAhead = relDiff >= 0;

  return (
    <div className="space-y-6">
      {/* Relative Marking KPIs (No raw % focus — Relative Standing vs Class Avg + Class Rank) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="gyan-card p-5">
          <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-stone-400">
            Total Marks Scored
          </div>
          <div className="mt-2 text-3xl font-extrabold">
            {reportCard.total_marks_scored}{" "}
            <span className="text-base font-semibold text-zinc-500 dark:text-stone-400">
              / {reportCard.total_max_marks}
            </span>
          </div>
          <p className="text-xs text-zinc-500 dark:text-stone-400 mt-1">
            Across {reportCard.total_tests_taken} evaluated test(s) • Class Avg Total:{" "}
            {reportCard.class_avg_total_marks}
          </p>
        </div>

        <div
          className={`gyan-card p-5 border ${
            isAhead
              ? "border-emerald-500/35 bg-emerald-500/5"
              : "border-rose-500/35 bg-rose-500/5"
          }`}
        >
          <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-stone-400 flex items-center justify-between">
            <span>Relative Standing</span>
            {isAhead ? (
              <TrendingUp className="h-4 w-4 text-emerald-500" />
            ) : (
              <TrendingDown className="h-4 w-4 text-rose-500" />
            )}
          </div>
          <div
            className={`mt-2 text-lg sm:text-xl font-extrabold ${
              isAhead
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-rose-600 dark:text-rose-400"
            }`}
          >
            {formatDiffText(relDiff)}
          </div>
          <p className="text-xs text-zinc-500 dark:text-stone-400 mt-1">
            Avg difference per test:{" "}
            <strong>
              {reportCard.avg_diff_per_test > 0 ? "+" : ""}
              {reportCard.avg_diff_per_test} marks
            </strong>
          </p>
        </div>

        <div className="gyan-card p-5 border-gold-500/35 bg-gold-500/5">
          <div className="text-xs font-semibold uppercase tracking-wider text-gold-700 dark:text-gold-300 flex items-center justify-between">
            <span>Class Rank (Class {reportCard.class_name})</span>
            <Trophy className="h-4 w-4 text-gold-500" />
          </div>
          <div className="mt-2 text-3xl font-extrabold text-gold-600 dark:text-gold-300">
            {reportCard.overall_class_rank ? `Rank #${reportCard.overall_class_rank}` : "—"}
          </div>
          <p className="text-xs text-zinc-500 dark:text-stone-400 mt-1">
            Out of {reportCard.total_ranked_students} evaluated classmate(s)
          </p>
        </div>
      </div>

      {/* Weekly / Monthly / Yearly Comparative Graph */}
      <div className="gyan-card p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-gold-500/20">
          <div>
            <h3 className="font-bold text-base flex items-center gap-2">
              <BarChart3 className="h-5 w-5 text-gold-500" />
              Your Marks vs Class Average
            </h3>
            <p className="text-xs text-zinc-500 dark:text-stone-400 mt-0.5">
              Compare your relative performance across Weekly, Monthly, and Yearly timelines
            </p>
          </div>

          <div className="inline-flex rounded-xl bg-ivory-100 dark:bg-obsidian-800 border border-gold-500/20 p-1 self-start">
            {[
              { key: "weekly", label: "Weekly" },
              { key: "monthly", label: "Monthly" },
              { key: "yearly", label: "Yearly" },
            ].map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setPeriod(t.key)}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                  period === t.key
                    ? "bg-obsidian-950 text-gold-400 border border-gold-500/35"
                    : "text-zinc-600 dark:text-stone-400 hover:text-gold-500"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Legend */}
        <div className="mt-4 flex flex-wrap items-center gap-5 text-xs">
          <div className="inline-flex items-center gap-2">
            <span className="h-3 w-3 rounded-sm bg-gradient-to-t from-gold-600 to-gold-300" />
            <span className="font-semibold">Your Marks</span>
          </div>
          <div className="inline-flex items-center gap-2">
            <span className="h-3 w-3 rounded-sm bg-zinc-400 dark:bg-stone-500" />
            <span className="font-semibold">Class Average</span>
          </div>
        </div>

        {/* Paired Vertical Bar Chart */}
        <div className="mt-6 overflow-x-auto pb-2">
          <div className="flex items-end gap-5 sm:gap-7 min-w-max h-56 pt-8 px-2">
            {graphPoints.map((pt, idx) => {
              const yourPct = Math.max(Math.round((pt.your_marks / maxGraphVal) * 100), 6);
              const avgPct = Math.max(Math.round((pt.class_avg / maxGraphVal) * 100), 6);
              return (
                <div
                  key={`${pt.label}-${idx}`}
                  className="flex flex-col items-center h-full justify-end min-w-[78px]"
                >
                  <div className="flex items-end gap-2 flex-1 w-full justify-center">
                    <div className="flex flex-col items-center h-full justify-end">
                      <span className="text-[10px] font-bold text-gold-600 dark:text-gold-300 mb-1">
                        {pt.your_marks}
                      </span>
                      <div className="w-6 sm:w-7 flex-1 flex items-end">
                        <div
                          style={{ height: `${yourPct}%` }}
                          className="w-full rounded-t-md bg-gradient-to-t from-gold-600 to-gold-300 transition-all duration-300"
                          title={`Your Marks: ${pt.your_marks} / ${pt.max_marks}`}
                        />
                      </div>
                    </div>

                    <div className="flex flex-col items-center h-full justify-end">
                      <span className="text-[10px] font-semibold text-zinc-500 dark:text-stone-400 mb-1">
                        {pt.class_avg}
                      </span>
                      <div className="w-6 sm:w-7 flex-1 flex items-end">
                        <div
                          style={{ height: `${avgPct}%` }}
                          className="w-full rounded-t-md bg-zinc-400/80 dark:bg-stone-500/80 transition-all duration-300"
                          title={`Class Average: ${pt.class_avg}`}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="mt-2.5 text-center">
                    <div className="text-[11px] font-bold truncate max-w-[96px]">
                      {pt.label}
                    </div>
                    {pt.sublabel && (
                      <div
                        className="text-[10px] text-zinc-500 dark:text-stone-400 truncate max-w-[96px]"
                        title={pt.sublabel}
                      >
                        {pt.sublabel}
                      </div>
                    )}
                    <div
                      className={`text-[10px] font-bold ${
                        pt.diff >= 0
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-rose-500"
                      }`}
                    >
                      {pt.diff > 0 ? `+${pt.diff}` : pt.diff}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Subject-Wise Strength Analysis */}
      <div className="gyan-card p-5 sm:p-6">
        <div className="pb-4 border-b border-gold-500/20">
          <h3 className="font-bold text-base">Subject-Wise Strength Analysis</h3>
          <p className="text-xs text-zinc-500 dark:text-stone-400 mt-0.5">
            Subjects at or above class average are marked Strong; subjects below class average need focused practice.
          </p>
        </div>

        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {reportCard.subject_strengths.map((sub) => (
            <div
              key={sub.subject}
              className={`rounded-xl border p-4 flex items-center justify-between gap-3 ${
                sub.is_strong
                  ? "border-emerald-500/30 bg-emerald-500/5"
                  : "border-rose-500/30 bg-rose-500/5"
              }`}
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="font-bold text-sm">{sub.subject}</h4>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold border ${
                      sub.is_strong
                        ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35"
                        : "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/35"
                    }`}
                  >
                    {sub.is_strong ? (
                      <CheckCircle2 className="h-3 w-3" />
                    ) : (
                      <AlertCircle className="h-3 w-3" />
                    )}
                    {sub.strength_label}
                  </span>
                </div>
                <p className="text-xs text-zinc-600 dark:text-stone-400 mt-1.5">
                  Your Avg: <strong>{sub.student_avg}</strong> vs Class Avg:{" "}
                  <strong>{sub.class_avg}</strong> ({sub.tests_count} test
                  {sub.tests_count > 1 ? "s" : ""})
                </p>
              </div>

              <div
                className={`text-right shrink-0 font-extrabold text-sm ${
                  sub.is_strong
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-rose-600 dark:text-rose-400"
                }`}
              >
                {sub.diff_vs_class_avg > 0 ? "+" : ""}
                {sub.diff_vs_class_avg}
                <span className="block text-[10px] font-normal text-zinc-500 dark:text-stone-400">
                  marks
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Individual Test History */}
      <div className="gyan-card overflow-hidden">
        <div className="px-5 py-4 border-b border-gold-500/20">
          <h3 className="font-bold text-base">Test-by-Test Relative Performance</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-ivory-100 dark:bg-obsidian-800 text-xs uppercase text-zinc-600 dark:text-stone-400">
              <tr>
                <th className="px-4 py-3">Test &amp; Subject</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3 text-right">Your Marks</th>
                <th className="px-4 py-3 text-right">Class Avg</th>
                <th className="px-4 py-3 text-right">Vs Class Avg</th>
                <th className="px-4 py-3 text-right">Rank</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gold-500/15">
              {reportCard.test_history.map((t) => (
                <tr key={t.test_id}>
                  <td className="px-4 py-3">
                    <div className="font-bold">{t.title}</div>
                    <div className="text-xs text-zinc-500 dark:text-stone-400">
                      {t.subject} • {t.test_type === "online_mcq" ? "Online MCQ" : "Offline Paper"}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs text-zinc-500 dark:text-stone-400">
                    {formatDate(t.test_date)}
                  </td>
                  <td className="px-4 py-3 text-right font-bold">
                    {t.marks_obtained} / {t.total_marks}
                  </td>
                  <td className="px-4 py-3 text-right text-zinc-600 dark:text-stone-300">
                    {t.class_average}
                  </td>
                  <td
                    className={`px-4 py-3 text-right font-bold ${
                      t.diff_vs_class_avg >= 0
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-rose-500"
                    }`}
                  >
                    {t.diff_vs_class_avg > 0 ? "+" : ""}
                    {t.diff_vs_class_avg}
                  </td>
                  <td className="px-4 py-3 text-right font-extrabold text-gold-600 dark:text-gold-400">
                    {t.rank ? `#${t.rank}/${t.total_participants}` : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
