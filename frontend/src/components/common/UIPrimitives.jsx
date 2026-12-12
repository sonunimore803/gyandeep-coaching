import { AlertTriangle, Loader2, X } from "lucide-react";
import { mediaUrl } from "../../utils/format";

export function StatusBadge({ status }) {
  const styles = {
    approved:
      "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
    pending:
      "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
    rejected:
      "bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/30",
    active:
      "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
    inactive:
      "bg-zinc-500/15 text-zinc-600 dark:text-stone-400 border-zinc-500/30",
    paid:
      "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
    due:
      "bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/30",
  };
  const cls = styles[String(status).toLowerCase()] || styles.inactive;
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold capitalize ${cls}`}
    >
      {status}
    </span>
  );
}

export function LoadingState({ label = "Loading data..." }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <Loader2 className="h-8 w-8 animate-spin text-gold-500 mb-3" />
      <p className="text-sm text-zinc-600 dark:text-stone-400">{label}</p>
    </div>
  );
}

export function ErrorAlert({ message, onRetry }) {
  if (!message) return null;
  return (
    <div className="rounded-xl border border-red-500/35 bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-200 flex items-center justify-between gap-3">
      <div className="flex items-center gap-2.5">
        <AlertTriangle className="h-4 w-4 shrink-0 text-red-500" />
        <span>{message}</span>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="text-xs font-bold underline hover:no-underline shrink-0"
        >
          Retry
        </button>
      )}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="gyan-card py-14 px-6 text-center flex flex-col items-center">
      {Icon && (
        <div className="h-12 w-12 rounded-2xl bg-gold-500/10 border border-gold-500/25 flex items-center justify-center mb-4">
          <Icon className="h-6 w-6 text-gold-500" />
        </div>
      )}
      <h3 className="text-base font-bold">{title}</h3>
      {description && (
        <p className="text-sm text-zinc-600 dark:text-stone-400 mt-1 max-w-md">
          {description}
        </p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Modal({ open, onClose, title, subtitle, maxWidth = "max-w-lg", children }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm overflow-y-auto">
      <div
        className={`gyan-card w-full ${maxWidth} shadow-2xl overflow-hidden my-auto`}
        role="dialog"
        aria-modal="true"
      >
        <div className="flex items-start justify-between gap-4 border-b border-gold-500/20 px-5 py-4">
          <div>
            <h2 className="text-lg font-bold">{title}</h2>
            {subtitle && (
              <p className="text-xs text-zinc-600 dark:text-stone-400 mt-0.5">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 hover:bg-gold-500/10 transition"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="p-5 max-h-[80vh] overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = "Confirm",
  danger = false,
  loading = false,
}) {
  return (
    <Modal open={open} onClose={onClose} title={title} maxWidth="max-w-md">
      <p className="text-sm text-zinc-700 dark:text-stone-300 leading-relaxed">
        {message}
      </p>
      <div className="mt-6 flex items-center justify-end gap-3">
        <button
          type="button"
          onClick={onClose}
          disabled={loading}
          className="gyan-btn-outline text-sm"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={loading}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition ${
            danger
              ? "bg-red-600 hover:bg-red-700 text-white"
              : "gyan-btn-gold"
          }`}
        >
          {loading && <Loader2 className="h-4 w-4 animate-spin" />}
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}

export function StudentAvatar({ name, photoUrl, size = "md" }) {
  const url = mediaUrl(photoUrl);
  const dims =
    size === "lg"
      ? "h-16 w-16 text-xl"
      : size === "sm"
      ? "h-9 w-9 text-xs"
      : "h-11 w-11 text-sm";

  if (url) {
    return (
      <img
        src={url}
        alt={name}
        className={`${dims} rounded-full object-cover ring-1 ring-gold-500/40 shrink-0`}
      />
    );
  }
  const initials = (name || "S")
    .split(" ")
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();
  return (
    <div
      className={`${dims} rounded-full bg-gold-500/15 border border-gold-500/35 text-gold-600 dark:text-gold-300 font-bold flex items-center justify-center shrink-0`}
    >
      {initials}
    </div>
  );
}
