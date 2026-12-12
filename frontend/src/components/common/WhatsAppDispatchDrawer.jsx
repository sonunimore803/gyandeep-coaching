import { useState } from "react";
import { Check, ExternalLink, MessageCircle, Send } from "lucide-react";
import { Modal } from "./UIPrimitives";

export function WhatsAppDispatchDrawer({ open, onClose, result, title = "WhatsApp Dispatch Summary" }) {
  const [openedIds, setOpenedIds] = useState({});

  if (!open || !result) return null;

  const markOpened = (studentId) => {
    setOpenedIds((prev) => ({ ...prev, [studentId]: true }));
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      subtitle={
        result.cloud_api_configured
          ? `Meta Cloud API Active • ${result.sent_count} sent, ${result.failed_count} failed`
          : `Meta API keys not set in .env — using wa.me Click-to-Chat fallback (${result.total_recipients} recipients)`
      }
      maxWidth="max-w-2xl"
    >
      <div className="space-y-4">
        <div
          className={`rounded-xl border p-3.5 text-xs leading-relaxed ${
            result.cloud_api_configured
              ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-200"
              : "border-gold-500/35 bg-gold-500/10 text-gold-800 dark:text-gold-200"
          }`}
        >
          {result.cloud_api_configured ? (
            <div className="flex items-center gap-2 font-semibold">
              <Send className="h-4 w-4 shrink-0" />
              Messages dispatched via Meta WhatsApp Cloud API and recorded in Message Logs.
            </div>
          ) : (
            <div>
              <strong>Fallback Mode (`wa.me` links):</strong> `WHATSAPP_TOKEN` / `WHATSAPP_PHONE_NUMBER_ID` are not configured in backend `.env`. Click &quot;Open WhatsApp&quot; below to send pre-filled messages directly in one click. Every entry is also logged in Message Logs.
            </div>
          )}
        </div>

        {result.items.length === 0 ? (
          <p className="text-sm text-center py-6 text-zinc-500 dark:text-stone-400">
            No matching recipients found for this selection.
          </p>
        ) : (
          <div className="space-y-3 max-h-[55vh] overflow-y-auto pr-1">
            {result.items.map((item) => {
              const isSent = item.status === "sent";
              const isFailed = item.status === "failed";
              const wasClicked = openedIds[item.student_id];

              return (
                <div
                  key={item.student_id}
                  className="rounded-xl border border-gold-500/20 bg-ivory-100/50 dark:bg-obsidian-800/60 p-3.5 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-bold text-sm">{item.student_name}</span>
                      <span className="text-xs text-zinc-500 dark:text-stone-400 ml-2">
                        Class {item.class_name} • Parent: {item.parent_name} (+{item.phone})
                      </span>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase border ${
                        isSent
                          ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/30"
                          : isFailed
                          ? "bg-red-500/15 text-red-500 border-red-500/30"
                          : "bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/30"
                      }`}
                    >
                      {item.status === "fallback_wa_link" ? "Ready (wa.me)" : item.status}
                    </span>
                  </div>

                  <p className="text-xs text-zinc-600 dark:text-stone-300 whitespace-pre-line bg-white/60 dark:bg-obsidian-950/60 rounded-lg p-2.5 border border-gold-500/15">
                    {item.message}
                  </p>

                  {item.error_message && (
                    <p className="text-[11px] text-red-500">{item.error_message}</p>
                  )}

                  {!isSent && (
                    <div className="flex justify-end">
                      <a
                        href={item.wa_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => markOpened(item.student_id)}
                        className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
                          wasClicked
                            ? "bg-emerald-700/25 border border-emerald-500/40 text-emerald-600 dark:text-emerald-300"
                            : "bg-emerald-600 hover:bg-emerald-500 text-white"
                        }`}
                      >
                        {wasClicked ? <Check className="h-3.5 w-3.5" /> : <MessageCircle className="h-3.5 w-3.5" />}
                        {wasClicked ? "Opened in WhatsApp" : "Open WhatsApp"}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <div className="flex justify-end pt-2">
          <button type="button" onClick={onClose} className="gyan-btn-gold text-sm">
            Done
          </button>
        </div>
      </div>
    </Modal>
  );
}
