import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Info,
  Loader2,
  MessageCircle,
  RefreshCw,
  Send,
} from "lucide-react";
import { whatsappApi } from "../../api/endpoints";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { ALLOWED_CLASSES, extractApiError, formatDate } from "../../utils/format";
import {
  EmptyState,
  ErrorAlert,
  LoadingState,
} from "../../components/common/UIPrimitives";
import { WhatsAppDispatchDrawer } from "../../components/common/WhatsAppDispatchDrawer";
import { DashboardLayout } from "../../components/layout/DashboardLayout";

export function WhatsAppCenterPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const availableClasses =
    user?.role === "teacher" ? user.assigned_classes || [] : ALLOWED_CLASSES;

  const [statusInfo, setStatusInfo] = useState(null);
  const [templates, setTemplates] = useState([]);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Bulk Composer
  const [audience, setAudience] = useState("all");
  const [targetClass, setTargetClass] = useState(availableClasses[0] || "10th");
  const [templateKey, setTemplateKey] = useState("fee_reminder");
  const [customNote, setCustomNote] = useState("");
  const [overrideBody, setOverrideBody] = useState("");
  const [sending, setSending] = useState(false);

  // Dispatch Drawer
  const [dispatchResult, setDispatchResult] = useState(null);

  // Logs filters
  const [logClassFilter, setLogClassFilter] = useState("");

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [st, tpls, logRows] = await Promise.all([
        whatsappApi.status(),
        whatsappApi.listTemplates(),
        whatsappApi.logs({ class_name: logClassFilter || undefined }),
      ]);
      setStatusInfo(st);
      setTemplates(tpls);
      setLogs(logRows);
      if (tpls.length > 0 && !overrideBody) {
        const match = tpls.find((t) => t.key === templateKey) || tpls[0];
        setTemplateKey(match.key);
        setOverrideBody(match.body);
      }
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, [logClassFilter]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleSelectTemplate = (key) => {
    setTemplateKey(key);
    const tpl = templates.find((t) => t.key === key);
    if (tpl) setOverrideBody(tpl.body);
  };

  const handleBulkSend = async (e) => {
    e.preventDefault();
    setSending(true);
    try {
      const payload = {
        audience,
        target_class:
          audience === "class" || (audience === "pending_fees" && targetClass)
            ? targetClass
            : null,
        template_key: templateKey,
        custom_note: customNote.trim() || null,
        override_body: overrideBody.trim() || null,
      };
      const res = await whatsappApi.sendBulk(payload);
      setDispatchResult(res);
      showToast(
        res.cloud_api_configured
          ? `Dispatched to ${res.sent_count} parents via Meta Cloud API!`
          : `Prepared ${res.total_recipients} wa.me click-to-chat links!`,
        "success"
      );
      const updatedLogs = await whatsappApi.logs({
        class_name: logClassFilter || undefined,
      });
      setLogs(updatedLogs);
    } catch (err) {
      showToast(extractApiError(err), "error");
    } finally {
      setSending(false);
    }
  };

  return (
    <DashboardLayout
      title="WhatsApp Center (Meta Cloud API & Bulk Links)"
      subtitle="Send bulk parent messages to all classes, one class, or pending-fee parents with delivery logs"
    >
      {loading ? (
        <LoadingState label="Loading WhatsApp Center..." />
      ) : error ? (
        <ErrorAlert message={error} onRetry={loadAll} />
      ) : (
        <div className="space-y-6">
          {/* Cloud API Configuration Status Banner */}
          {statusInfo && (
            <div
              className={`gyan-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                statusInfo.cloud_api_configured
                  ? "border-emerald-500/40 bg-emerald-500/10"
                  : "border-gold-500/40 bg-gold-500/10"
              }`}
            >
              <div className="flex items-start gap-3">
                {statusInfo.cloud_api_configured ? (
                  <CheckCircle2 className="h-5 w-5 text-emerald-500 shrink-0 mt-0.5" />
                ) : (
                  <Info className="h-5 w-5 text-gold-500 shrink-0 mt-0.5" />
                )}
                <div className="text-xs leading-relaxed">
                  {statusInfo.cloud_api_configured ? (
                    <>
                      <strong className="text-sm text-emerald-700 dark:text-emerald-300">
                        Meta WhatsApp Business Cloud API Connected
                      </strong>
                      <p className="text-zinc-600 dark:text-stone-300 mt-0.5">
                        Phone Number ID: {statusInfo.phone_number_id_masked} • API {statusInfo.api_version}. Bulk messages dispatch directly via Meta Graph API.
                      </p>
                    </>
                  ) : (
                    <>
                      <strong className="text-sm text-gold-700 dark:text-gold-300">
                        Running in Automatic `wa.me` Fallback Mode
                      </strong>
                      <p className="text-zinc-600 dark:text-stone-300 mt-0.5">
                        Meta Cloud API keys (`WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`) are empty in `backend/.env`. Bulk dispatch works smoothly by generating pre-filled `wa.me` links and logging every message!
                      </p>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Bulk Composer Card */}
          <form onSubmit={handleBulkSend} className="gyan-card p-6 space-y-5">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-gold-500/20">
              <h2 className="font-bold text-base flex items-center gap-2">
                <MessageCircle className="h-5 w-5 text-emerald-500" />
                Bulk Message Composer
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1.5">
                  Target Audience *
                </label>
                <select
                  className="gyan-input text-sm"
                  value={audience}
                  onChange={(e) => setAudience(e.target.value)}
                >
                  <option value="all">
                    {user?.role === "super_admin"
                      ? "All Approved Parents (All Classes)"
                      : "All Parents in My Assigned Classes"}
                  </option>
                  <option value="class">Class-wise Group</option>
                  <option value="pending_fees">Pending-Fee Parents Only</option>
                </select>
              </div>

              {(audience === "class" || audience === "pending_fees") && (
                <div>
                  <label className="block text-xs font-semibold mb-1.5">
                    {audience === "pending_fees" ? "Filter Class (Optional)" : "Select Class *"}
                  </label>
                  <select
                    className="gyan-input text-sm"
                    value={targetClass}
                    onChange={(e) => setTargetClass(e.target.value)}
                  >
                    {audience === "pending_fees" && (
                      <option value="">All Allowed Classes</option>
                    )}
                    {availableClasses.map((c) => (
                      <option key={c} value={c}>
                        Class {c}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold mb-1.5">
                  Message Template *
                </label>
                <select
                  className="gyan-input text-sm"
                  value={templateKey}
                  onChange={(e) => handleSelectTemplate(e.target.value)}
                >
                  {templates.map((t) => (
                    <option key={t.key} value={t.key}>
                      {t.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {templateKey === "general_announcement" && (
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Notice Text (`{`{custom_note}`}`)
                </label>
                <input
                  type="text"
                  placeholder="Enter announcement text..."
                  className="gyan-input text-sm"
                  value={customNote}
                  onChange={(e) => setCustomNote(e.target.value)}
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold mb-1">
                Message Body Preview (Editable • Variables auto-fill per student)
              </label>
              <textarea
                rows={5}
                required
                className="gyan-input text-sm leading-relaxed"
                value={overrideBody}
                onChange={(e) => setOverrideBody(e.target.value)}
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={sending}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-6 py-2.5 text-sm shadow transition"
              >
                {sending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                {statusInfo?.cloud_api_configured
                  ? "Send Bulk via Cloud API"
                  : "Generate Bulk WhatsApp Links"}
              </button>
            </div>
          </form>

          {/* Message Logs Table */}
          <div className="gyan-card overflow-hidden">
            <div className="px-6 py-4 border-b border-gold-500/20 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-bold text-base">WhatsApp Message Logs ({logs.length})</h2>
                <p className="text-xs text-zinc-500 dark:text-stone-400">
                  Tracks recipient, timestamp, channel (Cloud API / wa.me link), and delivery status
                </p>
              </div>

              <div className="flex items-center gap-2">
                <select
                  className="gyan-input text-xs py-1.5 w-36"
                  value={logClassFilter}
                  onChange={(e) => setLogClassFilter(e.target.value)}
                >
                  <option value="">All Classes</option>
                  {availableClasses.map((c) => (
                    <option key={c} value={c}>
                      Class {c}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={loadAll}
                  className="gyan-btn-outline text-xs py-1.5 px-3"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Refresh
                </button>
              </div>
            </div>

            {logs.length === 0 ? (
              <div className="p-10">
                <EmptyState
                  icon={MessageCircle}
                  title="No WhatsApp messages logged yet"
                  description="Send a bulk message, notes alert, or test result notification to see delivery history here."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-ivory-100 dark:bg-obsidian-800 text-xs uppercase text-zinc-600 dark:text-stone-400">
                    <tr>
                      <th className="px-5 py-3">Student &amp; Phone</th>
                      <th className="px-5 py-3">Template / Channel</th>
                      <th className="px-5 py-3">Message</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gold-500/15">
                    {logs.map((row) => (
                      <tr key={row.id}>
                        <td className="px-5 py-3">
                          <div className="font-bold">{row.student_name || "Parent"}</div>
                          <div className="text-xs text-zinc-500 dark:text-stone-400">
                            {row.class_name ? `Class ${row.class_name} • ` : ""}+{row.recipient_phone}
                          </div>
                        </td>
                        <td className="px-5 py-3 text-xs">
                          <div className="font-semibold">{row.template_key || "custom"}</div>
                          <div className="text-zinc-500 dark:text-stone-400 uppercase">
                            {row.channel}
                          </div>
                        </td>
                        <td className="px-5 py-3 text-xs max-w-md">
                          <p className="line-clamp-2 text-zinc-600 dark:text-stone-300">
                            {row.message_body}
                          </p>
                          {row.error_message && (
                            <p className="text-red-500 mt-0.5">{row.error_message}</p>
                          )}
                        </td>
                        <td className="px-5 py-3">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold border ${
                              row.status === "sent" ||
                              row.status === "delivered" ||
                              row.status === "read"
                                ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/30"
                                : row.status === "failed"
                                ? "bg-red-500/15 text-red-500 border-red-500/30"
                                : "bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/30"
                            }`}
                          >
                            {row.status === "fallback_wa_link" ? "wa.me link" : row.status}
                          </span>
                        </td>
                        <td className="px-5 py-3 text-xs text-zinc-500 dark:text-stone-400">
                          {formatDate(row.created_at)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      <WhatsAppDispatchDrawer
        open={Boolean(dispatchResult)}
        onClose={() => setDispatchResult(null)}
        result={dispatchResult}
        title="Bulk WhatsApp Dispatch Results"
      />
    </DashboardLayout>
  );
}
