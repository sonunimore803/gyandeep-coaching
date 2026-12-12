import { useEffect, useState } from "react";
import { Copy, ExternalLink, Loader2, MessageCircle } from "lucide-react";
import { whatsappApi } from "../../api/endpoints";
import { extractApiError } from "../../utils/format";
import { useToast } from "../../context/ToastContext";
import { ErrorAlert, Modal } from "./UIPrimitives";

const TEMPLATE_LABELS = [
  { key: "fee_reminder", label: "Fee Reminder" },
  { key: "payment_received", label: "Payment Received" },
  { key: "admission_approved", label: "Admission Approved" },
  { key: "general_announcement", label: "Announcement / Notice" },
];

export function WhatsAppSendModal({
  open,
  onClose,
  student,
  initialTemplateKey = "fee_reminder",
  paymentId = null,
}) {
  const { showToast } = useToast();
  const [templateKey, setTemplateKey] = useState(initialTemplateKey);
  const [customNote, setCustomNote] = useState("");
  const [message, setMessage] = useState("");
  const [waUrl, setWaUrl] = useState("");
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (open) {
      setTemplateKey(initialTemplateKey);
      setCustomNote("");
    }
  }, [open, initialTemplateKey, student?.id, paymentId]);

  useEffect(() => {
    if (!open || !student) return;
    let cancelled = false;

    const loadPreview = async () => {
      setLoading(true);
      setError("");
      try {
        const res = await whatsappApi.generateLink({
          student_id: student.student_id || student.id,
          template_key: templateKey,
          payment_id: templateKey === "payment_received" ? paymentId : null,
          custom_note: templateKey === "general_announcement" ? customNote : null,
        });
        if (!cancelled) {
          setMessage(res.message);
          setWaUrl(res.wa_url);
          setPhone(res.phone);
        }
      } catch (err) {
        if (!cancelled) {
          setError(extractApiError(err));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadPreview();
    return () => {
      cancelled = true;
    };
  }, [open, student, templateKey, paymentId, customNote]);

  const handleMessageEdit = (newText) => {
    setMessage(newText);
    const digits = (phone || "").replace(/\D/g, "");
    setWaUrl(`https://wa.me/${digits}?text=${encodeURIComponent(newText)}`);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      showToast("Message copied to clipboard", "success");
    } catch {
      showToast("Could not copy message", "error");
    }
  };

  if (!student) return null;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Send on WhatsApp"
      subtitle={`To ${student.parent_name} (Parent of ${student.student_name} • Class ${student.class_name})`}
      maxWidth="max-w-xl"
    >
      <div className="space-y-4">
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-stone-400 mb-2">
            Message Type
          </label>
          <div className="grid grid-cols-2 gap-2">
            {TEMPLATE_LABELS.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setTemplateKey(item.key)}
                className={`rounded-xl border px-3 py-2 text-xs font-semibold text-left transition ${
                  templateKey === item.key
                    ? "border-gold-500 bg-gold-500/15 text-gold-700 dark:text-gold-300"
                    : "border-gold-500/20 hover:border-gold-500/45"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {templateKey === "general_announcement" && (
          <div>
            <label className="block text-xs font-semibold mb-1.5">
              Notice / Announcement Text
            </label>
            <input
              type="text"
              className="gyan-input text-sm"
              placeholder="e.g., Tomorrow coaching timing is 4:00 PM to 6:00 PM."
              value={customNote}
              onChange={(e) => setCustomNote(e.target.value)}
            />
          </div>
        )}

        <ErrorAlert message={error} />

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-stone-400">
              Pre-filled WhatsApp Message (Editable)
            </label>
            {phone && (
              <span className="text-xs font-mono text-emerald-600 dark:text-emerald-400">
                +{phone}
              </span>
            )}
          </div>
          {loading ? (
            <div className="flex items-center justify-center py-8 border border-gold-500/20 rounded-xl">
              <Loader2 className="h-5 w-5 animate-spin text-gold-500 mr-2" />
              <span className="text-sm">Preparing message...</span>
            </div>
          ) : (
            <textarea
              rows={7}
              className="gyan-input text-sm leading-relaxed"
              value={message}
              onChange={(e) => handleMessageEdit(e.target.value)}
            />
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <button
            type="button"
            onClick={handleCopy}
            disabled={!message}
            className="gyan-btn-outline text-sm"
          >
            <Copy className="h-4 w-4" />
            Copy Text
          </button>

          <div className="flex items-center gap-2">
            <button type="button" onClick={onClose} className="gyan-btn-outline text-sm">
              Close
            </button>
            <a
              href={waUrl || "#"}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => {
                if (!waUrl) e.preventDefault();
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-4 py-2.5 text-sm shadow-lg transition"
            >
              <MessageCircle className="h-4 w-4" />
              Open WhatsApp
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </div>
    </Modal>
  );
}
