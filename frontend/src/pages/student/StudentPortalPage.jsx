import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Award,
  BookOpen,
  ClipboardCheck,
  FileText,
  HelpCircle,
  Loader2,
  Megaphone,
  Camera, Printer,
  UserCheck,
} from "lucide-react";
import { feesApi, studentsApi, testsApi } from "../../api/endpoints";
import { useToast } from "../../context/ToastContext";
import { extractApiError, formatDate, formatINR } from "../../utils/format";
import {
  ErrorAlert,
  LoadingState,
  StatusBadge,
  StudentAvatar,
} from "../../components/common/UIPrimitives";
import { ReportCardAnalytics } from "../../components/common/ReportCardAnalytics";
import { DashboardLayout } from "../../components/layout/DashboardLayout";

export function StudentPortalPage() {
  const { showToast } = useToast();
  const [profile, setProfile] = useState(null);
  const [ledger, setLedger] = useState(null);
  const [reportCard, setReportCard] = useState(null);
  const [recentResults, setRecentResults] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [pdfId, setPdfId] = useState(null);

  const loadPortal = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [me, feeData, myRes, card] = await Promise.all([
        studentsApi.me(),
        feesApi.me(),
        testsApi.myResults(),
        testsApi.myReportCard(),
      ]);
      setProfile(me);
      setLedger(feeData);
      setRecentResults(myRes);
      setReportCard(card);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPortal();
  }, [loadPortal]);

  const handleMyPhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const updated = await studentsApi.uploadMyPhoto(file);
      setProfile(updated);
      showToast("Profile photo updated permanently!", "success");
    } catch (err) {
      showToast(extractApiError(err), "error");
    }
  };

  const handleReceipt = async (payment, autoPrint = false) => {
    setPdfId(payment.id);
    try {
      const blob = await feesApi.fetchReceiptBlob(payment.id);
      const url = URL.createObjectURL(new Blob([blob], { type: "application/pdf" }));
      if (autoPrint) {
        const win = window.open(url, "_blank", "noopener,noreferrer");
        if (win) win.onload = () => win.print();
      } else {
        const a = document.createElement("a");
        a.href = url;
        a.download = `${payment.receipt_number}.pdf`;
        a.click();
      }
    } catch (err) {
      showToast(extractApiError(err), "error");
    } finally {
      setPdfId(null);
    }
  };

  return (
    <DashboardLayout
      title="Student & Parent Portal"
      subtitle="Track your relative class rank, subject strengths, study notes, tests, and fee receipts"
    >
      {loading ? (
        <LoadingState label="Loading student portal..." />
      ) : error ? (
        <ErrorAlert message={error} onRetry={loadPortal} />
      ) : profile && ledger ? (
        <div className="space-y-6">
          {/* Profile Card */}
          <div className="gyan-card p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="flex flex-col items-center shrink-0">
                <StudentAvatar
                  name={profile.student_name}
                  photoUrl={profile.photo_url}
                  size="lg"
                />
                <label className="mt-1.5 inline-flex items-center gap-1 cursor-pointer text-[11px] font-bold text-gold-600 dark:text-gold-400 hover:underline">
                  <Camera className="h-3 w-3" />
                  Change DP
                  <input type="file" accept="image/*" className="hidden" onChange={handleMyPhotoUpload} />
                </label>
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-xl font-bold">{profile.student_name}</h2>
                  <span className="rounded-lg bg-gold-500/15 border border-gold-500/30 px-2.5 py-0.5 text-xs font-bold text-gold-700 dark:text-gold-300">
                    Class {profile.class_name}
                  </span>
                  <StatusBadge status={profile.approval_status} />
                </div>
                <p className="text-xs text-zinc-500 dark:text-stone-400 mt-1">
                  Reg ID: <span className="font-mono font-bold">{profile.registration_no}</span> • Parent:{" "}
                  {profile.parent_name} (+{profile.parent_whatsapp})
                </p>
                <p className="text-xs text-zinc-500 dark:text-stone-400">
                  School: {profile.school_name}
                </p>
              </div>
            </div>

            {profile.class_teacher_name && (
              <div className="rounded-xl border border-gold-500/25 bg-gold-500/10 px-4 py-3 text-xs">
                <div className="font-semibold text-zinc-600 dark:text-stone-400 flex items-center gap-1.5">
                  <UserCheck className="h-3.5 w-3.5 text-gold-500" />
                  Assigned Class Teacher
                </div>
                <div className="font-bold text-sm text-gold-700 dark:text-gold-300 mt-0.5">
                  {profile.class_teacher_name}
                </div>
              </div>
            )}
          </div>

          {/* Quick Shortcuts */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {[
              { label: "My Notes", desc: "Study PDFs & docs", to: "/my-notes", icon: BookOpen },
              { label: "My Tests", desc: "Attempt MCQ tests", to: "/my-tests", icon: ClipboardCheck },
              { label: "My Results", desc: `${recentResults.length} evaluated`, to: "/my-results", icon: Award },
              { label: "Ask Doubts", desc: "Q&A with teacher", to: "/my-doubts", icon: HelpCircle },
              { label: "Notices", desc: "Class & institute", to: "/announcements", icon: Megaphone },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className="gyan-card p-4 hover:border-gold-500/60 transition flex items-center gap-3"
                >
                  <div className="h-10 w-10 rounded-xl bg-gold-500/15 border border-gold-500/30 flex items-center justify-center shrink-0">
                    <Icon className="h-5 w-5 text-gold-500" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-bold text-sm">{item.label}</div>
                    <div className="text-[11px] text-zinc-500 dark:text-stone-400 truncate">
                      {item.desc}
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>

          {/* Relative Performance, Class Rank, Comparative Graph & Strong/Weak Subjects */}
          <ReportCardAnalytics reportCard={reportCard} />

          {/* Fee KPIs */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="gyan-card p-5">
              <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-stone-400">
                Total Fees
              </div>
              <div className="mt-2 text-3xl font-extrabold">
                {formatINR(ledger.total_fees)}
              </div>
              {ledger.fee_plan && (
                <p className="text-xs text-zinc-500 dark:text-stone-400 mt-1">
                  {ledger.fee_plan.fee_type === "monthly"
                    ? "Monthly Fee Plan"
                    : "Full-Year Fee Plan"}{" "}
                  • {ledger.fee_plan.academic_year}
                </p>
              )}
            </div>

            <div className="gyan-card p-5">
              <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-stone-400">
                Paid Amount
              </div>
              <div className="mt-2 text-3xl font-extrabold text-emerald-600 dark:text-emerald-400">
                {formatINR(ledger.total_paid)}
              </div>
              <p className="text-xs text-zinc-500 dark:text-stone-400 mt-1">
                {ledger.payments.length} receipt(s) issued
              </p>
            </div>

            <div className="gyan-card p-5">
              <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-stone-400">
                Pending Fees
              </div>
              <div
                className={`mt-2 text-3xl font-extrabold ${
                  ledger.pending_fees > 0
                    ? "text-red-500"
                    : "text-emerald-600 dark:text-emerald-400"
                }`}
              >
                {formatINR(ledger.pending_fees)}
              </div>
              <p className="text-xs text-zinc-500 dark:text-stone-400 mt-1">
                {ledger.fee_plan
                  ? ledger.pending_fees === 0
                    ? "All fees cleared!"
                    : "Pay via Cash, UPI, or Bank at coaching desk"
                  : "Fee structure will be updated by office shortly"}
              </p>
            </div>
          </div>

          {/* Payment History */}
          <div className="gyan-card overflow-hidden">
            <div className="px-6 py-4 border-b border-gold-500/20">
              <h3 className="font-bold text-base">My Fee Payment History &amp; Receipts</h3>
            </div>

            {ledger.payments.length === 0 ? (
              <div className="p-10 text-center text-sm text-zinc-500 dark:text-stone-400">
                No fee payments recorded yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-ivory-100 dark:bg-obsidian-800 text-xs uppercase text-zinc-600 dark:text-stone-400">
                    <tr>
                      <th className="px-5 py-3.5">Receipt No</th>
                      <th className="px-5 py-3.5">Date</th>
                      <th className="px-5 py-3.5">Mode</th>
                      <th className="px-5 py-3.5 text-right">Amount</th>
                      <th className="px-5 py-3.5 text-right">Receipt PDF</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gold-500/15">
                    {ledger.payments.map((p) => (
                      <tr key={p.id}>
                        <td className="px-5 py-3.5 font-mono font-bold text-gold-700 dark:text-gold-300">
                          {p.receipt_number}
                        </td>
                        <td className="px-5 py-3.5">{formatDate(p.payment_date)}</td>
                        <td className="px-5 py-3.5 uppercase font-semibold">
                          {p.payment_mode}
                        </td>
                        <td className="px-5 py-3.5 text-right font-bold text-emerald-600 dark:text-emerald-400">
                          {formatINR(p.amount_paid)}
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => handleReceipt(p, false)}
                              disabled={pdfId === p.id}
                              className="gyan-btn-outline text-xs py-1.5 px-3"
                            >
                              {pdfId === p.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <FileText className="h-3.5 w-3.5 text-gold-500" />
                              )}
                              Download
                            </button>
                            <button
                              type="button"
                              onClick={() => handleReceipt(p, true)}
                              disabled={pdfId === p.id}
                              className="gyan-btn-outline text-xs py-1.5 px-2.5"
                              title="Print Receipt"
                            >
                              <Printer className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </DashboardLayout>
  );
}
