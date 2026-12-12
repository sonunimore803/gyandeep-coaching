import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  ClipboardCheck,
  Clock,
  FileText,
  IndianRupee,
  Loader2,
  Megaphone,
  Users,
} from "lucide-react";
import { dashboardApi, feesApi } from "../../api/endpoints";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { extractApiError, formatDate, formatINR } from "../../utils/format";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { ErrorAlert, LoadingState } from "../../components/common/UIPrimitives";

export function DashboardPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [downloadingId, setDownloadingId] = useState(null);

  const loadSummary = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await dashboardApi.summary();
      setData(res);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSummary();
  }, []);

  const openReceiptPdf = async (paymentId, receiptNumber) => {
    setDownloadingId(paymentId);
    try {
      const blob = await feesApi.fetchReceiptBlob(paymentId);
      const url = URL.createObjectURL(new Blob([blob], { type: "application/pdf" }));
      window.open(url, "_blank", "noopener,noreferrer");
      showToast(`Opened receipt ${receiptNumber}`, "success");
    } catch (err) {
      showToast(extractApiError(err), "error");
    } finally {
      setDownloadingId(null);
    }
  };

  const scopeSubtitle =
    user?.role === "super_admin"
      ? "All Classes (5th to 10th) • Super Admin Overview"
      : `Assigned Classes: ${
          data?.scoped_classes?.length
            ? data.scoped_classes.map((c) => `Class ${c}`).join(", ")
            : "None assigned yet"
        }`;

  return (
    <DashboardLayout title="Dashboard" subtitle={scopeSubtitle}>
      {loading ? (
        <LoadingState label="Loading coaching analytics..." />
      ) : error ? (
        <ErrorAlert message={error} onRetry={loadSummary} />
      ) : data ? (
        <div className="space-y-6">
          {/* Teacher without class notice */}
          {user?.role === "teacher" && data.scoped_classes.length === 0 && (
            <div className="gyan-card p-5 border-amber-500/40 bg-amber-500/10 text-sm">
              No classes are currently assigned to your teacher account. Please ask the Super Admin to assign your class (5th–10th).
            </div>
          )}

          {/* KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="gyan-card p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-stone-400">
                  Approved Students
                </span>
                <div className="h-9 w-9 rounded-xl bg-gold-500/15 flex items-center justify-center">
                  <Users className="h-4 w-4 text-gold-500" />
                </div>
              </div>
              <div className="mt-3 text-3xl font-extrabold">
                {data.total_approved_students}
              </div>
              <Link
                to="/students"
                className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-gold-600 dark:text-gold-400 hover:underline"
              >
                Manage students <ArrowRight className="h-3 w-3" />
              </Link>
            </div>

            <div className="gyan-card p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-stone-400">
                  Pending Approvals
                </span>
                <div className="h-9 w-9 rounded-xl bg-amber-500/15 flex items-center justify-center">
                  <Clock className="h-4 w-4 text-amber-500" />
                </div>
              </div>
              <div className="mt-3 text-3xl font-extrabold text-amber-500">
                {data.pending_approvals}
              </div>
              <Link
                to="/students?status=pending"
                className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-gold-600 dark:text-gold-400 hover:underline"
              >
                Review applications <ArrowRight className="h-3 w-3" />
              </Link>
            </div>

            <div className="gyan-card p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-stone-400">
                  Total Fees Collected
                </span>
                <div className="h-9 w-9 rounded-xl bg-emerald-500/15 flex items-center justify-center">
                  <IndianRupee className="h-4 w-4 text-emerald-500" />
                </div>
              </div>
              <div className="mt-3 text-3xl font-extrabold text-emerald-600 dark:text-emerald-400">
                {formatINR(data.total_fees_collected)}
              </div>
              <p className="mt-3 text-xs text-zinc-500 dark:text-stone-400">
                Out of {formatINR(data.total_fees_expected)} expected
              </p>
            </div>

            <div className="gyan-card p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-stone-400">
                  Pending Fees ({data.defaulters_count} Due)
                </span>
                <div className="h-9 w-9 rounded-xl bg-red-500/15 flex items-center justify-center">
                  <AlertCircle className="h-4 w-4 text-red-500" />
                </div>
              </div>
              <div className="mt-3 text-3xl font-extrabold text-red-600 dark:text-red-400">
                {formatINR(data.total_fees_pending)}
              </div>
              <Link
                to="/fees?tab=defaulters"
                className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-gold-600 dark:text-gold-400 hover:underline"
              >
                View defaulters &amp; remind <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
          </div>

          {/* Academic Activity Summary Row (Notes, Tests, Announcements) */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Link
              to="/tests"
              className="gyan-card p-5 flex items-center justify-between hover:border-gold-500/50 transition"
            >
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-stone-400">
                  Published Tests
                </div>
                <div className="mt-1 text-2xl font-extrabold">
                  {data.upcoming_tests_count ?? 0}
                </div>
              </div>
              <div className="h-10 w-10 rounded-xl bg-gold-500/15 flex items-center justify-center">
                <ClipboardCheck className="h-5 w-5 text-gold-500" />
              </div>
            </Link>

            <Link
              to="/notes"
              className="gyan-card p-5 flex items-center justify-between hover:border-gold-500/50 transition"
            >
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-stone-400">
                  Study Notes Uploaded
                </div>
                <div className="mt-1 text-2xl font-extrabold">
                  {data.total_notes_count ?? 0}
                </div>
              </div>
              <div className="h-10 w-10 rounded-xl bg-gold-500/15 flex items-center justify-center">
                <BookOpen className="h-5 w-5 text-gold-500" />
              </div>
            </Link>

            <Link
              to="/announcements"
              className="gyan-card p-5 flex items-center justify-between hover:border-gold-500/50 transition"
            >
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-stone-400">
                  Recent Notices
                </div>
                <div className="mt-1 text-2xl font-extrabold">
                  {data.recent_announcements?.length ?? 0}
                </div>
              </div>
              <div className="h-10 w-10 rounded-xl bg-gold-500/15 flex items-center justify-center">
                <Megaphone className="h-5 w-5 text-gold-500" />
              </div>
            </Link>
          </div>

          {/* Charts Row */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Monthly Fee Collection Chart */}
            <div className="gyan-card p-6">
              <div className="flex items-center justify-between mb-6">
                <div>
                  <h2 className="font-bold text-base">Monthly Fee Collection</h2>
                  <p className="text-xs text-zinc-500 dark:text-stone-400">
                    Last 6 months collected fees (INR)
                  </p>
                </div>
              </div>

              {(() => {
                const maxAmt = Math.max(
                  ...data.monthly_fee_collection.map((m) => m.amount_collected),
                  1
                );
                return (
                  <div className="grid grid-cols-6 gap-2 sm:gap-4 items-end h-52 pt-6">
                    {data.monthly_fee_collection.map((item) => {
                      const pct = Math.max(
                        Math.round((item.amount_collected / maxAmt) * 100),
                        item.amount_collected > 0 ? 10 : 3
                      );
                      return (
                        <div
                          key={item.month_key}
                          className="flex flex-col items-center h-full justify-end group"
                        >
                          <span className="text-[10px] font-bold text-gold-600 dark:text-gold-300 mb-1.5 text-center truncate w-full">
                            {item.amount_collected > 0
                              ? formatINR(item.amount_collected)
                              : "₹0"}
                          </span>
                          <div className="w-full max-w-[42px] flex-1 flex items-end">
                            <div
                              style={{ height: `${pct}%` }}
                              className="w-full rounded-t-lg bg-gradient-to-t from-gold-600 to-gold-300 transition-all duration-300 group-hover:brightness-110"
                              title={`${item.month_label}: ${formatINR(item.amount_collected)}`}
                            />
                          </div>
                          <span className="mt-2 text-[11px] font-semibold text-zinc-500 dark:text-stone-400 text-center">
                            {item.month_label.split(" ")[0]}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>

            {/* Class-wise Strength Chart */}
            <div className="gyan-card p-6">
              <div className="flex items-center justify-between mb-5">
                <div>
                  <h2 className="font-bold text-base">Class-wise Student Strength</h2>
                  <p className="text-xs text-zinc-500 dark:text-stone-400">
                    Active approved students &amp; assigned class teacher
                  </p>
                </div>
              </div>

              {data.class_wise_strength.length === 0 ? (
                <p className="text-sm text-zinc-500 dark:text-stone-400 py-8 text-center">
                  No classes assigned.
                </p>
              ) : (
                <div className="space-y-3.5">
                  {(() => {
                    const maxCount = Math.max(
                      ...data.class_wise_strength.map((c) => c.student_count),
                      1
                    );
                    return data.class_wise_strength.map((row) => {
                      const widthPct = Math.max(
                        Math.round((row.student_count / maxCount) * 100),
                        row.student_count > 0 ? 12 : 4
                      );
                      return (
                        <div key={row.class_name}>
                          <div className="flex items-center justify-between text-xs mb-1">
                            <div>
                              <span className="font-bold">Class {row.class_name}</span>
                              <span className="text-zinc-500 dark:text-stone-400 ml-2">
                                • {row.teacher_name || "Unassigned"}
                              </span>
                            </div>
                            <span className="font-bold text-gold-600 dark:text-gold-400">
                              {row.student_count} students
                            </span>
                          </div>
                          <div className="h-2.5 w-full rounded-full bg-ivory-200 dark:bg-obsidian-800 overflow-hidden">
                            <div
                              style={{ width: `${widthPct}%` }}
                              className="h-full rounded-full bg-gradient-to-r from-gold-600 to-gold-400 transition-all duration-300"
                            />
                          </div>
                        </div>
                      );
                    });
                  })()}
                </div>
              )}
            </div>
          </div>

          {/* Bottom Grid: Pending Registrations + Recent Payments */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="gyan-card p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-bold text-base">Pending Admissions</h2>
                <Link
                  to="/students?status=pending"
                  className="text-xs font-bold text-gold-600 dark:text-gold-400 hover:underline"
                >
                  View all
                </Link>
              </div>
              {data.pending_registrations.length === 0 ? (
                <p className="text-sm text-zinc-500 dark:text-stone-400 py-6 text-center">
                  All registration requests have been reviewed.
                </p>
              ) : (
                <div className="divide-y divide-gold-500/15">
                  {data.pending_registrations.map((s) => (
                    <div key={s.id} className="py-3 flex items-center justify-between gap-3">
                      <div>
                        <div className="font-semibold text-sm">{s.student_name}</div>
                        <div className="text-xs text-zinc-500 dark:text-stone-400">
                          Class {s.class_name} • {s.registration_no} • Parent: {s.parent_name}
                        </div>
                      </div>
                      <Link
                        to={`/students?status=pending&search=${encodeURIComponent(s.registration_no)}`}
                        className="gyan-btn-outline text-xs py-1.5 px-3 shrink-0"
                      >
                        Review
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="gyan-card p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-bold text-base">Recent Fee Payments</h2>
                <Link
                  to="/fees"
                  className="text-xs font-bold text-gold-600 dark:text-gold-400 hover:underline"
                >
                  Open Fees Ledger
                </Link>
              </div>
              {data.recent_payments.length === 0 ? (
                <p className="text-sm text-zinc-500 dark:text-stone-400 py-6 text-center">
                  No fee payments recorded yet.
                </p>
              ) : (
                <div className="divide-y divide-gold-500/15">
                  {data.recent_payments.map((p) => (
                    <div key={p.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-semibold text-sm truncate">
                          {p.student_name}{" "}
                          <span className="text-xs font-normal text-zinc-500 dark:text-stone-400">
                            (Class {p.class_name})
                          </span>
                        </div>
                        <div className="text-xs text-zinc-500 dark:text-stone-400">
                          {p.receipt_number} • {formatDate(p.payment_date)} • {p.payment_mode.toUpperCase()}
                        </div>
                      </div>
                      <div className="flex items-center gap-2.5 shrink-0">
                        <span className="font-bold text-sm text-emerald-600 dark:text-emerald-400">
                          {formatINR(p.amount_paid)}
                        </span>
                        <button
                          type="button"
                          onClick={() => openReceiptPdf(p.id, p.receipt_number)}
                          disabled={downloadingId === p.id}
                          className="rounded-lg border border-gold-500/30 p-1.5 text-gold-600 dark:text-gold-400 hover:bg-gold-500/10"
                          title="Open PDF Receipt"
                        >
                          {downloadingId === p.id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <FileText className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </DashboardLayout>
  );
}
