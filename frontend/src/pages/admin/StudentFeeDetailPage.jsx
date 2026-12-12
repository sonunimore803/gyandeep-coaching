import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Calculator,
  FileText,
  IndianRupee,
  Loader2,
  MessageCircle,
  PlusCircle,
  Printer,
} from "lucide-react";
import { feesApi } from "../../api/endpoints";
import { useToast } from "../../context/ToastContext";
import { extractApiError, formatDate, formatINR } from "../../utils/format";
import {
  ErrorAlert,
  LoadingState,
  Modal,
  StatusBadge,
  StudentAvatar,
} from "../../components/common/UIPrimitives";
import { WhatsAppSendModal } from "../../components/common/WhatsAppSendModal";
import { DashboardLayout } from "../../components/layout/DashboardLayout";

export function StudentFeeDetailPage() {
  const { id } = useParams();
  const { showToast } = useToast();

  const [ledger, setLedger] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Fee Plan Modal
  const [planOpen, setPlanOpen] = useState(false);
  const [planForm, setPlanForm] = useState({
    academic_year: "2026-27",
    fee_type: "monthly",
    monthly_amount: "1200",
    duration_months: "10",
    base_fees: "12000",
    discount_amount: "0",
    notes: "",
  });
  const [savingPlan, setSavingPlan] = useState(false);

  // Payment Modal
  const [payOpen, setPayOpen] = useState(false);
  const [payForm, setPayForm] = useState({
    amount_paid: "",
    payment_date: new Date().toISOString().slice(0, 10),
    payment_mode: "cash",
    reference_no: "",
    note: "",
  });
  const [savingPay, setSavingPay] = useState(false);

  // PDF Loading
  const [pdfId, setPdfId] = useState(null);

  // WhatsApp Modal
  const [waConfig, setWaConfig] = useState({ open: false, templateKey: "fee_reminder", paymentId: null });

  const loadLedger = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await feesApi.getLedger(id);
      setLedger(data);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadLedger();
  }, [loadLedger]);

  const openPlanModal = () => {
    if (ledger?.fee_plan) {
      const p = ledger.fee_plan;
      setPlanForm({
        academic_year: p.academic_year,
        fee_type: p.fee_type,
        monthly_amount: p.monthly_amount ? String(p.monthly_amount) : "",
        duration_months: p.duration_months ? String(p.duration_months) : "10",
        base_fees: String(p.base_fees),
        discount_amount: String(p.discount_amount),
        notes: p.notes || "",
      });
    } else {
      setPlanForm({
        academic_year: "2026-27",
        fee_type: "monthly",
        monthly_amount: "1200",
        duration_months: "10",
        base_fees: "12000",
        discount_amount: "0",
        notes: "",
      });
    }
    setPlanOpen(true);
  };

  const handlePlanFieldChange = (patch) => {
    const next = { ...planForm, ...patch };
    if (
      next.fee_type === "monthly" &&
      (patch.monthly_amount !== undefined ||
        patch.duration_months !== undefined ||
        patch.fee_type === "monthly")
    ) {
      const m = Number(next.monthly_amount || 0);
      const d = Number(next.duration_months || 0);
      if (m > 0 && d > 0) {
        next.base_fees = String(Math.round(m * d * 100) / 100);
      }
    }
    setPlanForm(next);
  };

  const handleSavePlan = async (e) => {
    e.preventDefault();
    setSavingPlan(true);
    try {
      const payload = {
        academic_year: planForm.academic_year.trim(),
        fee_type: planForm.fee_type,
        monthly_amount:
          planForm.fee_type === "monthly" && planForm.monthly_amount
            ? Number(planForm.monthly_amount)
            : null,
        duration_months:
          planForm.fee_type === "monthly" && planForm.duration_months
            ? Number(planForm.duration_months)
            : null,
        base_fees: Number(planForm.base_fees),
        discount_amount: Number(planForm.discount_amount || 0),
        notes: planForm.notes.trim() || null,
      };
      const updated = await feesApi.savePlan(id, payload);
      setLedger(updated);
      setPlanOpen(false);
      showToast("Fee plan saved successfully!", "success");
    } catch (err) {
      showToast(extractApiError(err), "error");
    } finally {
      setSavingPlan(false);
    }
  };

  const openPayModal = () => {
    setPayForm({
      amount_paid: ledger?.pending_fees > 0 ? String(ledger.pending_fees) : "",
      payment_date: new Date().toISOString().slice(0, 10),
      payment_mode: "cash",
      reference_no: "",
      note: "",
    });
    setPayOpen(true);
  };

  const handleRecordPayment = async (e) => {
    e.preventDefault();
    setSavingPay(true);
    try {
      const created = await feesApi.recordPayment(id, {
        amount_paid: Number(payForm.amount_paid),
        payment_date: payForm.payment_date,
        payment_mode: payForm.payment_mode,
        reference_no: payForm.reference_no.trim() || null,
        note: payForm.note.trim() || null,
      });
      showToast(`Payment recorded (${created.receipt_number})!`, "success");
      setPayOpen(false);
      await loadLedger();
    } catch (err) {
      showToast(extractApiError(err), "error");
    } finally {
      setSavingPay(false);
    }
  };

  const handleDownloadReceipt = async (payment, autoPrint = false) => {
    setPdfId(payment.id);
    try {
      const blob = await feesApi.fetchReceiptBlob(payment.id);
      const url = URL.createObjectURL(new Blob([blob], { type: "application/pdf" }));
      if (autoPrint) {
        const win = window.open(url, "_blank", "noopener,noreferrer");
        if (win) {
          win.onload = () => win.print();
        }
      } else {
        const link = document.createElement("a");
        link.href = url;
        link.download = `${payment.receipt_number}.pdf`;
        link.click();
      }
    } catch (err) {
      showToast(extractApiError(err), "error");
    } finally {
      setPdfId(null);
    }
  };

  const computedNetPlan = Math.max(
    Number(planForm.base_fees || 0) - Number(planForm.discount_amount || 0),
    0
  );

  return (
    <DashboardLayout
      title="Student Fee Ledger"
      subtitle="Flexible monthly/annual fee structure, payment history & printable PDF receipts"
    >
      <div className="mb-4">
        <Link
          to="/fees"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-gold-600 dark:text-gold-400 hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Fees & Defaulters
        </Link>
      </div>

      {loading ? (
        <LoadingState label="Loading student fee ledger..." />
      ) : error ? (
        <ErrorAlert message={error} onRetry={loadLedger} />
      ) : ledger ? (
        <div className="space-y-6">
          {/* Student Header Card */}
          <div className="gyan-card p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="flex items-center gap-4">
              <StudentAvatar
                name={ledger.student_name}
                photoUrl={ledger.photo_url}
                size="lg"
              />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-xl font-bold">{ledger.student_name}</h2>
                  <span className="rounded-lg bg-gold-500/15 border border-gold-500/30 px-2.5 py-0.5 text-xs font-bold text-gold-700 dark:text-gold-300">
                    Class {ledger.class_name}
                  </span>
                  <StatusBadge status={ledger.approval_status} />
                </div>
                <p className="text-xs text-zinc-500 dark:text-stone-400 mt-1">
                  Reg ID: <span className="font-mono font-semibold">{ledger.registration_no}</span> • Parent:{" "}
                  {ledger.parent_name} (+{ledger.parent_whatsapp})
                </p>
                <p className="text-xs text-zinc-500 dark:text-stone-400">
                  School: {ledger.school_name}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={openPlanModal}
                className="gyan-btn-outline text-xs"
              >
                <Calculator className="h-4 w-4 text-gold-500" />
                {ledger.fee_plan ? "Edit Fee Plan" : "Set Fee Plan"}
              </button>

              {ledger.fee_plan && ledger.pending_fees > 0 && (
                <button
                  type="button"
                  onClick={openPayModal}
                  className="gyan-btn-gold text-xs"
                >
                  <PlusCircle className="h-4 w-4" />
                  Record Payment
                </button>
              )}

              <button
                type="button"
                onClick={() =>
                  setWaConfig({
                    open: true,
                    templateKey: ledger.pending_fees > 0 ? "fee_reminder" : "payment_received",
                    paymentId: ledger.payments?.[0]?.id || null,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2.5 text-xs font-bold transition"
              >
                <MessageCircle className="h-4 w-4" />
                Send on WhatsApp
              </button>
            </div>
          </div>

          {/* 3 Summary Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="gyan-card p-5">
              <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-stone-400">
                Total Applicable Fees
              </div>
              <div className="mt-2 text-3xl font-extrabold">
                {formatINR(ledger.total_fees)}
              </div>
              {ledger.fee_plan ? (
                <p className="text-xs text-zinc-500 dark:text-stone-400 mt-1.5">
                  {ledger.fee_plan.fee_type === "monthly"
                    ? `Monthly: ${formatINR(ledger.fee_plan.monthly_amount)} × ${ledger.fee_plan.duration_months} mos`
                    : "Full-Year Plan"}{" "}
                  • Session {ledger.fee_plan.academic_year}
                  {ledger.fee_plan.discount_amount > 0 &&
                    ` • Discount: ${formatINR(ledger.fee_plan.discount_amount)}`}
                </p>
              ) : (
                <p className="text-xs text-amber-500 mt-1.5 font-semibold">
                  Click &quot;Set Fee Plan&quot; to configure student fees.
                </p>
              )}
            </div>

            <div className="gyan-card p-5">
              <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-stone-400">
                Total Fees Paid
              </div>
              <div className="mt-2 text-3xl font-extrabold text-emerald-600 dark:text-emerald-400">
                {formatINR(ledger.total_paid)}
              </div>
              <p className="text-xs text-zinc-500 dark:text-stone-400 mt-1.5">
                {ledger.payments.length} payment(s) recorded
              </p>
            </div>

            <div className="gyan-card p-5">
              <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-stone-400">
                Pending Balance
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
              <p className="text-xs text-zinc-500 dark:text-stone-400 mt-1.5">
                {ledger.fee_plan && ledger.pending_fees === 0
                  ? "All dues cleared!"
                  : "Balance remaining for current session"}
              </p>
            </div>
          </div>

          {/* Payment History Table */}
          <div className="gyan-card overflow-hidden">
            <div className="px-6 py-4 border-b border-gold-500/20 flex items-center justify-between">
              <h3 className="font-bold text-base">Full Payment History & PDF Receipts</h3>
              {ledger.fee_plan && ledger.pending_fees > 0 && (
                <button
                  type="button"
                  onClick={openPayModal}
                  className="text-xs font-bold text-gold-600 dark:text-gold-400 hover:underline"
                >
                  + Add Payment
                </button>
              )}
            </div>

            {ledger.payments.length === 0 ? (
              <div className="p-10 text-center text-sm text-zinc-500 dark:text-stone-400">
                No payments recorded yet for this student.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-ivory-100 dark:bg-obsidian-800 text-xs uppercase text-zinc-600 dark:text-stone-400">
                    <tr>
                      <th className="px-5 py-3.5">Receipt No</th>
                      <th className="px-5 py-3.5">Date</th>
                      <th className="px-5 py-3.5">Mode & Reference</th>
                      <th className="px-5 py-3.5">Note</th>
                      <th className="px-5 py-3.5 text-right">Amount</th>
                      <th className="px-5 py-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gold-500/15">
                    {ledger.payments.map((p) => (
                      <tr key={p.id} className="hover:bg-gold-500/5 transition">
                        <td className="px-5 py-3.5 font-mono font-bold text-gold-700 dark:text-gold-300">
                          {p.receipt_number}
                        </td>
                        <td className="px-5 py-3.5">{formatDate(p.payment_date)}</td>
                        <td className="px-5 py-3.5">
                          <span className="uppercase font-semibold">{p.payment_mode}</span>
                          {p.reference_no && (
                            <span className="block text-xs text-zinc-500 dark:text-stone-400">
                              Ref: {p.reference_no}
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-3.5 text-zinc-600 dark:text-stone-400">
                          {p.note || "—"}
                        </td>
                        <td className="px-5 py-3.5 text-right font-bold text-emerald-600 dark:text-emerald-400">
                          {formatINR(p.amount_paid)}
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => handleDownloadReceipt(p, false)}
                              disabled={pdfId === p.id}
                              className="gyan-btn-outline text-xs py-1.5 px-2.5"
                              title="Download PDF Receipt"
                            >
                              {pdfId === p.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <FileText className="h-3.5 w-3.5 text-gold-500" />
                              )}
                              PDF
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDownloadReceipt(p, true)}
                              disabled={pdfId === p.id}
                              className="gyan-btn-outline text-xs py-1.5 px-2.5"
                              title="Print PDF Receipt"
                            >
                              <Printer className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setWaConfig({
                                  open: true,
                                  templateKey: "payment_received",
                                  paymentId: p.id,
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-xl bg-emerald-600/15 border border-emerald-500/35 text-emerald-700 dark:text-emerald-300 px-2.5 py-1.5 text-xs font-bold hover:bg-emerald-600/25"
                              title="Send Receipt Confirmation on WhatsApp"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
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

      {/* Configure Fee Plan Modal */}
      <Modal
        open={planOpen}
        onClose={() => setPlanOpen(false)}
        title="Configure Student Fee Plan"
        subtitle="Flexible Monthly or Full-Year fee structure"
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleSavePlan} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Academic Year *</label>
              <input
                type="text"
                required
                className="gyan-input text-sm"
                value={planForm.academic_year}
                onChange={(e) => handlePlanFieldChange({ academic_year: e.target.value })}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Plan Type *</label>
              <select
                className="gyan-input text-sm"
                value={planForm.fee_type}
                onChange={(e) => handlePlanFieldChange({ fee_type: e.target.value })}
              >
                <option value="monthly">Monthly Plan</option>
                <option value="full_year">Full-Year Package</option>
              </select>
            </div>
          </div>

          {planForm.fee_type === "monthly" && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Monthly Fee (INR) *</label>
                <input
                  type="number"
                  min="1"
                  required
                  className="gyan-input text-sm"
                  value={planForm.monthly_amount}
                  onChange={(e) => handlePlanFieldChange({ monthly_amount: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Duration (Months) *</label>
                <input
                  type="number"
                  min="1"
                  max="24"
                  required
                  className="gyan-input text-sm"
                  value={planForm.duration_months}
                  onChange={(e) => handlePlanFieldChange({ duration_months: e.target.value })}
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Base Total Fees (INR) *</label>
              <input
                type="number"
                min="1"
                step="0.01"
                required
                className="gyan-input text-sm"
                value={planForm.base_fees}
                onChange={(e) => handlePlanFieldChange({ base_fees: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Discount / Scholarship</label>
              <input
                type="number"
                min="0"
                step="0.01"
                className="gyan-input text-sm"
                value={planForm.discount_amount}
                onChange={(e) => handlePlanFieldChange({ discount_amount: e.target.value })}
              />
            </div>
          </div>

          <div className="rounded-xl border border-gold-500/30 bg-gold-500/10 px-4 py-3 flex items-center justify-between">
            <span className="text-xs font-semibold">Net Payable Total Fees:</span>
            <span className="text-lg font-extrabold text-gold-700 dark:text-gold-300">
              {formatINR(computedNetPlan)}
            </span>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Notes (Optional)</label>
            <input
              type="text"
              placeholder="e.g., Merit discount or installment arrangement"
              className="gyan-input text-sm"
              value={planForm.notes}
              onChange={(e) => handlePlanFieldChange({ notes: e.target.value })}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setPlanOpen(false)}
              className="gyan-btn-outline text-sm"
            >
              Cancel
            </button>
            <button type="submit" disabled={savingPlan} className="gyan-btn-gold text-sm">
              {savingPlan && <Loader2 className="h-4 w-4 animate-spin" />}
              Save Fee Plan
            </button>
          </div>
        </form>
      </Modal>

      {/* Record Payment Modal */}
      <Modal
        open={payOpen}
        onClose={() => setPayOpen(false)}
        title="Record Fee Payment"
        subtitle={`Pending Balance: ${formatINR(ledger?.pending_fees || 0)}`}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleRecordPayment} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Amount Paid (INR) *</label>
            <input
              type="number"
              step="0.01"
              min="1"
              max={ledger?.pending_fees || undefined}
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
              <label className="block text-xs font-semibold mb-1">Payment Mode *</label>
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
            <label className="block text-xs font-semibold mb-1">Reference / UTR (Optional)</label>
            <input
              type="text"
              className="gyan-input"
              value={payForm.reference_no}
              onChange={(e) => setPayForm({ ...payForm, reference_no: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Note (Optional)</label>
            <input
              type="text"
              className="gyan-input"
              value={payForm.note}
              onChange={(e) => setPayForm({ ...payForm, note: e.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setPayOpen(false)}
              className="gyan-btn-outline text-sm"
            >
              Cancel
            </button>
            <button type="submit" disabled={savingPay} className="gyan-btn-gold text-sm">
              {savingPay && <Loader2 className="h-4 w-4 animate-spin" />}
              Record & Generate Receipt
            </button>
          </div>
        </form>
      </Modal>

      <WhatsAppSendModal
        open={waConfig.open}
        onClose={() => setWaConfig((c) => ({ ...c, open: false }))}
        student={ledger}
        initialTemplateKey={waConfig.templateKey}
        paymentId={waConfig.paymentId}
      />
    </DashboardLayout>
  );
}
