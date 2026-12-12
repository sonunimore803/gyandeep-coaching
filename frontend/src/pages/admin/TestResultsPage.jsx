import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Award,
  Loader2,
  MessageCircle,
  Save,
  Send,
} from "lucide-react";
import { testsApi } from "../../api/endpoints";
import { useToast } from "../../context/ToastContext";
import { extractApiError } from "../../utils/format";
import {
  ErrorAlert,
  LoadingState,
  StatusBadge,
} from "../../components/common/UIPrimitives";
import { WhatsAppDispatchDrawer } from "../../components/common/WhatsAppDispatchDrawer";
import { DashboardLayout } from "../../components/layout/DashboardLayout";

export function TestResultsPage() {
  const { id } = useParams();
  const { showToast } = useToast();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Offline marks inputs mapped by student_id
  const [draftMarks, setDraftMarks] = useState({});
  const [savingMarks, setSavingMarks] = useState(false);

  // WhatsApp dispatch
  const [sendingWa, setSendingWa] = useState(false);
  const [dispatchResult, setDispatchResult] = useState(null);

  const loadResults = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await testsApi.results(id);
      setData(res);
      const initial = {};
      res.rows.forEach((r) => {
        initial[r.student_id] = {
          marks_obtained: r.marks_obtained !== null ? String(r.marks_obtained) : "",
          remarks: r.remarks || "",
        };
      });
      setDraftMarks(initial);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadResults();
  }, [loadResults]);

  const handleSaveOfflineMarks = async (e) => {
    e.preventDefault();
    const entries = Object.entries(draftMarks)
      .filter(([, val]) => val.marks_obtained !== "" && !Number.isNaN(Number(val.marks_obtained)))
      .map(([sid, val]) => ({
        student_id: Number(sid),
        marks_obtained: Number(val.marks_obtained),
        remarks: val.remarks || null,
      }));

    if (entries.length === 0) {
      showToast("Enter marks for at least one student.", "error");
      return;
    }

    setSavingMarks(true);
    try {
      const updated = await testsApi.saveOfflineMarks(id, entries);
      setData(updated);
      showToast("Offline test marks saved and ranks updated!", "success");
    } catch (err) {
      showToast(extractApiError(err), "error");
    } finally {
      setSavingMarks(false);
    }
  };

  const handleSendWhatsApp = async ({ studentId = null, sendAll = false }) => {
    setSendingWa(true);
    try {
      const res = await testsApi.sendMarksWhatsApp(id, {
        student_id: studentId,
        send_all: sendAll,
      });

      // If single student & wa_link fallback mode, open wa.me directly AND show toast!
      if (studentId && !res.cloud_api_configured && res.items.length === 1) {
        window.open(res.items[0].wa_url, "_blank", "noopener,noreferrer");
        showToast(`Opened WhatsApp for ${res.items[0].parent_name}`, "success");
      } else {
        setDispatchResult(res);
      }
    } catch (err) {
      showToast(extractApiError(err), "error");
    } finally {
      setSendingWa(false);
    }
  };

  return (
    <DashboardLayout
      title={data ? data.test.title : "Test Results & Marks"}
      subtitle={
        data
          ? `Class ${data.test.class_name} • ${data.test.subject} • ${
              data.test.test_type === "online_mcq" ? "Online MCQ" : "Offline Paper"
            }`
          : "Loading results..."
      }
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/tests"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-gold-600 dark:text-gold-400 hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Tests &amp; Marks
        </Link>

        {data && data.graded_count > 0 && (
          <button
            type="button"
            disabled={sendingWa}
            onClick={() => handleSendWhatsApp({ sendAll: true })}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2 text-xs font-bold shadow transition"
          >
            {sendingWa ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
            Send All Marks on WhatsApp ({data.graded_count})
          </button>
        )}
      </div>

      {loading ? (
        <LoadingState label="Loading results and rankings..." />
      ) : error ? (
        <ErrorAlert message={error} onRetry={loadResults} />
      ) : data ? (
        <div className="space-y-6">
          {/* KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="gyan-card p-4">
              <div className="text-xs font-semibold uppercase text-zinc-500 dark:text-stone-400">
                Total Marks
              </div>
              <div className="mt-1.5 text-2xl font-extrabold">{data.test.total_marks}</div>
            </div>
            <div className="gyan-card p-4">
              <div className="text-xs font-semibold uppercase text-zinc-500 dark:text-stone-400">
                Class Average
              </div>
              <div className="mt-1.5 text-2xl font-extrabold text-gold-600 dark:text-gold-400">
                {data.class_average !== null ? data.class_average : "—"}
              </div>
            </div>
            <div className="gyan-card p-4">
              <div className="text-xs font-semibold uppercase text-zinc-500 dark:text-stone-400">
                Highest Score
              </div>
              <div className="mt-1.5 text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
                {data.highest_marks !== null ? data.highest_marks : "—"}
              </div>
            </div>
            <div className="gyan-card p-4">
              <div className="text-xs font-semibold uppercase text-zinc-500 dark:text-stone-400">
                Graded / Total
              </div>
              <div className="mt-1.5 text-2xl font-extrabold">
                {data.graded_count} / {data.total_students}
              </div>
            </div>
          </div>

          {/* Offline Marks Entry Form (when offline_paper) */}
          {data.test.test_type === "offline_paper" && (
            <form onSubmit={handleSaveOfflineMarks} className="gyan-card overflow-hidden">
              <div className="px-6 py-4 border-b border-gold-500/20 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-bold text-base">
                    Enter / Update Offline Paper Marks (Max: {data.test.total_marks})
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-stone-400">
                    Leave blank for absent students, then click Save Marks.
                  </p>
                </div>
                <button type="submit" disabled={savingMarks} className="gyan-btn-gold text-xs">
                  {savingMarks ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4" />
                  )}
                  Save Marks
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-ivory-100 dark:bg-obsidian-800 text-xs uppercase text-zinc-600 dark:text-stone-400">
                    <tr>
                      <th className="px-5 py-3">Student</th>
                      <th className="px-5 py-3 w-40">Marks (/{data.test.total_marks})</th>
                      <th className="px-5 py-3">Teacher Remarks (Optional)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gold-500/15">
                    {data.rows.map((r) => (
                      <tr key={r.student_id}>
                        <td className="px-5 py-3">
                          <div className="font-bold">{r.student_name}</div>
                          <div className="text-xs text-zinc-500 dark:text-stone-400 font-mono">
                            {r.registration_no}
                          </div>
                        </td>
                        <td className="px-5 py-3">
                          <input
                            type="number"
                            step="0.5"
                            min="0"
                            max={data.test.total_marks}
                            placeholder="e.g., 21.5"
                            className="gyan-input text-sm py-1.5"
                            value={draftMarks[r.student_id]?.marks_obtained ?? ""}
                            onChange={(e) =>
                              setDraftMarks((prev) => ({
                                ...prev,
                                [r.student_id]: {
                                  ...prev[r.student_id],
                                  marks_obtained: e.target.value,
                                },
                              }))
                            }
                          />
                        </td>
                        <td className="px-5 py-3">
                          <input
                            type="text"
                            placeholder="Good improvement"
                            className="gyan-input text-sm py-1.5"
                            value={draftMarks[r.student_id]?.remarks ?? ""}
                            onChange={(e) =>
                              setDraftMarks((prev) => ({
                                ...prev,
                                [r.student_id]: {
                                  ...prev[r.student_id],
                                  remarks: e.target.value,
                                },
                              }))
                            }
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </form>
          )}

          {/* Ranked Results Table */}
          <div className="gyan-card overflow-hidden">
            <div className="px-6 py-4 border-b border-gold-500/20 flex items-center gap-2">
              <Award className="h-5 w-5 text-gold-500" />
              <h2 className="font-bold text-base">Merit List, Ranks &amp; WhatsApp Sharing</h2>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-ivory-100 dark:bg-obsidian-800 text-xs uppercase text-zinc-600 dark:text-stone-400">
                  <tr>
                    <th className="px-5 py-3.5">Rank</th>
                    <th className="px-5 py-3.5">Student</th>
                    <th className="px-5 py-3.5">Status</th>
                    <th className="px-5 py-3.5 text-right">Marks</th>
                    <th className="px-5 py-3.5 text-right">%</th>
                    <th className="px-5 py-3.5 text-right">WhatsApp Parent</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gold-500/15">
                  {data.rows.map((r) => (
                    <tr key={r.student_id} className="hover:bg-gold-500/5">
                      <td className="px-5 py-3.5 font-extrabold text-gold-600 dark:text-gold-400">
                        {r.rank ? `#${r.rank}` : "—"}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="font-bold">{r.student_name}</div>
                        <div className="text-xs text-zinc-500 dark:text-stone-400">
                          {r.registration_no} • Parent: {r.parent_name}
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        <StatusBadge
                          status={
                            r.marks_obtained !== null
                              ? r.status.replace("_", " ")
                              : "pending"
                          }
                        />
                      </td>
                      <td className="px-5 py-3.5 text-right font-bold">
                        {r.marks_obtained !== null
                          ? `${r.marks_obtained} / ${r.total_marks}`
                          : "—"}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        {r.percentage !== null ? `${r.percentage}%` : "—"}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        {r.marks_obtained !== null ? (
                          <button
                            type="button"
                            disabled={sendingWa}
                            onClick={() => handleSendWhatsApp({ studentId: r.student_id })}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600/15 border border-emerald-500/35 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-600/25 px-3 py-1.5 text-xs font-bold transition"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            Send Marks
                          </button>
                        ) : (
                          <span className="text-xs text-zinc-400">Not graded</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : null}

      <WhatsAppDispatchDrawer
        open={Boolean(dispatchResult)}
        onClose={() => setDispatchResult(null)}
        result={dispatchResult}
        title="Send Test Marks on WhatsApp"
      />
    </DashboardLayout>
  );
}
