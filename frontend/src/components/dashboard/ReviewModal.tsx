import { useEffect, useId, useRef, type KeyboardEvent } from 'react';
import { ClipboardCheck } from 'lucide-react';

interface Props {
  open: boolean;
  title: string;
  message: string;
  errorMessage?: string;
  confirmLabel?: string;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export default function ReviewModal({ open, title, message, errorMessage, confirmLabel = 'Confirmar', busy = false, onConfirm, onCancel }: Props) {
  const titleId = useId();
  const messageId = `${titleId}-message`;
  const errorId = `${titleId}-error`;
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) {
      previousFocusRef.current?.focus();
      previousFocusRef.current = null;
      return;
    }

    if (!previousFocusRef.current && document.activeElement instanceof HTMLElement) {
      previousFocusRef.current = document.activeElement;
    }
    if (busy) dialogRef.current?.focus();
    else cancelRef.current?.focus();
  }, [open, busy]);

  if (!open) return null;

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape' && !busy) {
      event.preventDefault();
      onCancel();
      return;
    }

    if (event.key !== 'Tab') return;
    const buttons = dialogRef.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)');
    if (!buttons?.length) {
      event.preventDefault();
      dialogRef.current?.focus();
      return;
    }

    const first = buttons[0];
    const last = buttons[buttons.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-unior-950/60 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={errorMessage ? `${messageId} ${errorId}` : messageId}
      onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onCancel(); }}
    >
      <div ref={dialogRef} tabIndex={-1} onKeyDown={handleKeyDown} className="w-full max-w-md overflow-hidden rounded-3xl border border-white/20 bg-paper-50 shadow-2xl outline-none animate-scale-in">
        <div className="relative overflow-hidden border-b border-unior-900/10 bg-unior-950 px-6 py-6">
          <div className="pointer-events-none absolute -right-8 -top-8 h-32 w-32 rounded-full bg-brand-400/10 blur-2xl" aria-hidden="true" />
          <div className="pointer-events-none absolute -bottom-6 left-0 h-20 w-20 rounded-full bg-unior-700/20 blur-xl" aria-hidden="true" />
          <div className="relative flex items-start gap-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-300/15 text-brand-300 ring-1 ring-brand-400/25">
              <ClipboardCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id={titleId} className="font-display text-xl font-semibold text-white">{title}</h2>
              <p id={messageId} className="mt-1.5 whitespace-pre-wrap text-sm leading-6 text-unior-200/70">{message}</p>
              {errorMessage && (
                <p id={errorId} role="alert" className="mt-3 rounded-xl border border-red-200/20 bg-red-950/30 px-3 py-2 text-xs font-medium leading-5 text-red-100">
                  {errorMessage}
                </p>
              )}
            </div>
          </div>
        </div>
        <div className="flex justify-end gap-2 bg-white/60 px-6 py-4">
          <button ref={cancelRef} type="button" onClick={onCancel} disabled={busy} className="btn-secondary px-4 py-2 text-xs">Cancelar</button>
          <button type="button" onClick={onConfirm} disabled={busy} className="btn-primary px-4 py-2 text-xs">
            {busy ? 'Procesando…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
