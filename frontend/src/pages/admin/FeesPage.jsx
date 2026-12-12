import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  IndianRupee,
  Loader2,
  MessageCircle,
  PlusCircle,
  Search,
} from "lucide-react";
import { feesApi } from "../../api/endpoints";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { ALLOWED_CLASSES, extractApiError, formatDate, formatINR } from "../../utils/format";
import {
  EmptyState,
  ErrorAlert,
  LoadingState,
  Modal,
  StudentAvatar,
} from "../../components/common/UIPrimitives";
import { WhatsAppSendModal } from "../../components/common/WhatsAppSendModal";
import { DashboardLayout } from "../../components/layout/DashboardLayout";

export function FeesPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [searchParams] = useSearchParams();

  const availableClasses =
    user?.role === "teacher" ? user.assigned_classes || [] : ALLOWED_CLASSES;

  const [tab, setTab] = useState(
    searchParams.get("tab") === "defaulters" ? "defaulters" : "all"
  );
  const [classFilter, setClassFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");

  const [summary, setSummary] = useState({
    items: [],
    total_expected_fees: 0,
    total_collected_fees: 0,
    total_pending_fees: 0,
    defaulters_count: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Quick Record Payment Modal
  const [payTarget, setPayTarget] = useState(null);
  const [payForm, setPayForm] = useState({
    amount_paid: "",
    payment_date: new Date().toISOString().slice(0, 10),
    payment_mode: "cash",
    reference_no: "",
    note: "",
  });
  const [paying, setPaying] = useState(false);

  // WhatsApp modal
  const [waStudent, setWaStudent] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = {};
      if (classFilter) params.class_name = classFilter;
      if (search.trim()) params.search = search.trim();
      if (tab === "all" && statusFilter !== "all") {
        params.status_filter = statusFilter;
      }

      const res =
        tab === "defaulters"
          ? await feesApi.listDefaulters(params)
          : await feesApi.listStudents(params);
      setSummary(res);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, [tab, classFilter, statusFilter, search]);

  useEffect(() => {
    const timer = setTimeout(loadData, 180);
    return () => clearTimeout(timer);
  }, [loadData]);

  const openQuickPay = (item) => {
    setPayTarget(item);
    setPayForm({
      amount_paid: item.pending_fees > 0 ? String(item.pending_fees) : "",
      payment_date: new Date().toISOString().slice(0, 10),
      payment_mode: "cash",
      reference_no: "",
      note: "",
    });
  };

  const handleQuickPay = async (e) => {
    e.preventDefault();
    if (!payTarget) return;
    setPaying(true);
    try {
      const payment = await feesApi.recordPayment(payTarget.student_id, {
        amount_paid: Number(payForm.amount_paid),
        payment_date: payForm.payment_date,
        payment_mode: payForm.payment_mode,
        reference_no: payForm.reference_no.trim() || null,
        note: payForm.note.trim() || null,
      });
      showToast(`Payment recorded! Receipt ${payment.receipt_number} ready.`, "success");
      setPayTarget(null);
      loadData();
    } catch (err) {
      showToast(extractApiError(err), "error");
    } finally {
      setPaying(false);
    }
  };

  return (
    <DashboardLayout
      title="Fees & Defaulters"
      subtitle="Manage student fee plans, record payments, track defaulters, and send WhatsApp fee reminders"
    >
      <div className="space-y-5">
        {/* Top Metrics */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="gyan-card p-4">
            <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-stone-400">
              Total Expected
            </div>
            <div className="mt-1.5 text-2xl font-extrabold">
              {formatINR(summary.total_expected_fees)}
            </div>
          </div>
          <div className="gyan-card p-4">
            <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-stone-400">
              Collected Fees
            </div>
            <div className="mt-1.5 text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
              {formatINR(summary.total_collected_fees)}
            </div>
          </div>
          <div className="gyan-card p-4">
            <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-stone-400">
              Pending Balance
            </div>
            <div className="mt-1.5 text-2xl font-extrabold text-red-600 dark:text-red-400">
              {formatINR(summary.total_pending_fees)}
            </div>
          </div>
          <div className="gyan-card p-4">
            <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-stone-400">
              Defaulters (Pending &gt; 0)
            </div>
            <div className="mt-1.5 text-2xl font-extrabold text-amber-500">
              {summary.defaulters_count}
            </div>
          </div>
        </div>

        {/* Filter & Tabs Card */}
        <div className="gyan-card p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setTab("all")}
                className={`rounded-xl px-4 py-2 text-xs font-bold border transition ${
                  tab === "all"
                    ? "border-gold-500 bg-gold-500/15 text-gold-700 dark:text-gold-300"
                    : "border-gold-500/20 text-zinc-600 dark:text-stone-400"
                }`}
              >
                All Students Fee Ledger
              </button>
              <button
                type="button"
                onClick={() => setTab("defaulters")}
                className={`rounded-xl px-4 py-2 text-xs font-bold border transition inline-flex items-center gap-1.5 ${
                  tab === "defaulters"
                    ? "border-red-500 bg-red-500/15 text-red-600 dark:text-red-300"
                    : "border-gold-500/20 text-zinc-600 dark:text-stone-400"
                }`}
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                Defaulters Dashboard ({summary.defaulters_count})
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="relative">
              <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                placeholder="Search student, reg no..."
                className="gyan-input pl-9 text-sm"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <select
              className="gyan-input text-sm"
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

            {tab === "all" && (
              <select
                className="gyan-input text-sm"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="all">All Fee Statuses</option>
                <option value="pending">Pending Balance Only</option>
                <option value="paid">Fully Paid Only</option>
                <option value="no_plan">Fee Plan Not Set</option>
              </select>
            )}
          </div>
        </div>

        {/* Table / Cards */}
        {loading ? (
          <LoadingState label="Loading fee records..." />
        ) : error ? (
          <ErrorAlert message={error} onRetry={loadData} />
        ) : summary.items.length === 0 ? (
          <EmptyState
            icon={tab === "defaulters" ? CheckCircle2 : IndianRupee}
            title={
              tab === "defaulters"
                ? "Zero fee defaulters!"
                : "No matching fee records"
            }
            description={
              tab === "defaulters"
                ? "All students with configured fee plans are up to date."
                : "Try changing your class or status filter."
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-3">
            {summary.items.map((item) => (
              <div
                key={item.student_id}
                className="gyan-card p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:border-gold-500/45 transition"
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <StudentAvatar name={item.student_name} photoUrl={item.photo_url} />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-bold text-base">{item.student_name}</h3>
                      <span className="rounded-lg bg-gold-500/15 border border-gold-500/30 px-2 py-0.5 text-[11px] font-bold text-gold-700 dark:text-gold-300">
                        Class {item.class_name}
                      </span>
                      {item.has_fee_plan ? (
                        <span className="text-[11px] uppercase font-semibold px-2 py-0.5 rounded-md bg-ivory-100 dark:bg-obsidian-800 text-zinc-600 dark:text-stone-300">
                          {item.fee_type === "monthly" ? "Monthly Plan" : "Full-Year Plan"}
                        </span>
                      ) : (
                        <span className="text-[11px] font-bold text-amber-500">
                          No Fee Plan Set
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-zinc-500 dark:text-stone-400 mt-1 flex flex-wrap gap-x-4 gap-y-1">
                      <span className="font-mono">{item.registration_no}</span>
                      <span>Parent: {item.parent_name} (+{item.parent_whatsapp})</span>
                      {item.last_payment_date && (
                        <span>Last Paid: {formatDate(item.last_payment_date)}</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Amounts + Actions */}
                <div className="flex flex-wrap items-center justify-between lg:justify-end gap-4">
                  <div className="grid grid-cols-3 gap-4 text-right">
                    <div>
                      <div className="text-[10px] uppercase text-zinc-500 dark:text-stone-400">
                        Total
                      </div>
                      <div className="text-sm font-bold">{formatINR(item.total_fees)}</div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase text-zinc-500 dark:text-stone-400">
                        Paid
                      </div>
                      <div className="text-sm font-bold text-emerald-600 dark:text-emerald-400">
                        {formatINR(item.total_paid)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase text-zinc-500 dark:text-stone-400">
                        Pending
                      </div>
                      <div
                        className={`text-sm font-extrabold ${
                          item.pending_fees > 0
                            ? "text-red-500"
                            : "text-emerald-600 dark:text-emerald-400"
                        }`}
                      >
                        {formatINR(item.pending_fees)}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {item.has_fee_plan && item.pending_fees > 0 && (
                      <button
                        type="button"
                        onClick={() => openQuickPay(item)}
                        className="gyan-btn-gold text-xs py-2 px-3"
                      >
                        <PlusCircle className="h-3.5 w-3.5" />
                        Pay
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setWaStudent(item)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600/15 border border-emerald-500/35 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-600/25 px-3 py-2 text-xs font-bold transition"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      {item.pending_fees > 0 ? "Fee Reminder" : "WhatsApp"}
                    </button>

                    <Link
                      to={`/fees/student/${item.student_id}`}
                      className="gyan-btn-outline text-xs py-2 px-3"
                    >
                      Ledger & PDF
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Quick Record Payment Modal */}
      <Modal
        open={Boolean(payTarget)}
        onClose={() => setPayTarget(null)}
        title="Record Fee Payment"
        subtitle={
          payTarget
            ? `${payTarget.student_name} • Pending: ${formatINR(payTarget.pending_fees)}`
            : ""
        }
        maxWidth="max-w-md"
      >
        <form onSubmit={handleQuickPay} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Amount Paid (INR) *</label>
            <input
              type="number"
              step="0.01"
              min="1"
              max={payTarget?.pending_fees || undefined}
              required
              className="gyan-input"
              value={payForm.amount_paid}
              onChange={(e) => setPayForm({ ...payForm, amount_paid: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Payment Date *</label>
              <input
                type="date"
                required
                className="gyan-input"
                value={payForm.payment_date}
                onChange={(e) => setPayForm({ ...payForm, payment_date: e.target.value })}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Mode *</label>
              <select
                className="gyan-input"
                value={payForm.payment_mode}
                onChange={(e) => setPayForm({ ...payForm, payment_mode: e.target.value })}
              >
                <option value="cash">Cash</option>
                <option value="upi">UPI</option>
                <option value="bank">Bank Transfer</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">
              Reference / UTR No (Optional)
            </label>
            <input
              type="text"
              placeholder="e.g., UPI-40291837"
              className="gyan-input"
              value={payForm.reference_no}
              onChange={(e) => setPayForm({ ...payForm, reference_no: e.target.value })}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Note (Optional)</label>
            <input
              type="text"
              placeholder="e.g., Monthly installment"
              className="gyan-input"
              value={payForm.note}
              onChange={(e) => setPayForm({ ...payForm, note: e.target.value })}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setPayTarget(null)}
              className="gyan-btn-outline text-sm"
            >
              Cancel
            </button>
            <button type="submit" disabled={paying} className="gyan-btn-gold text-sm">
              {paying && <Loader2 className="h-4 w-4 animate-spin" />}
              Save & Generate Receipt
            </button>
          </div>
        </form>
      </Modal>

      <WhatsAppSendModal
        open={Boolean(waStudent)}
        onClose={() => setWaStudent(null)}
        student={waStudent}
        initialTemplateKey={waStudent?.pending_fees > 0 ? "fee_reminder" : "general_announcement"}
      />
    </DashboardLayout>
  );
}
