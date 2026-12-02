import { useEffect, useId, useRef } from 'react';
import { AlertTriangle } from 'lucide-react';

interface Props {
  open: boolean;
  title: string;
  description: string;
  errorMessage?: string;
  confirmLabel?: string;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export default function ConfirmDialog({
  open,
  title,
  description,
  errorMessage,
  confirmLabel = 'Eliminar',
  busy = false,
  onConfirm,
  onCancel,
}: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = `${titleId}-description`;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      role="alertdialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onCancel();
      }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onCancel();
      }}
      className="w-[calc(100%-2rem)] max-w-md overflow-hidden rounded-3xl border border-white/20 bg-paper-50 p-0 text-ink-soft shadow-2xl backdrop:bg-unior-950/60 backdrop:backdrop-blur-sm"
    >
      <div className="relative overflow-hidden border-b border-unior-900/10 bg-white px-6 py-6">
        <div className="pointer-events-none absolute -right-8 -top-8 h-32 w-32 rounded-full bg-red-100 blur-2xl" aria-hidden="true" />
        <div className="relative flex items-start gap-4">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-red-50 text-red-700 ring-1 ring-red-200">
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 id={titleId} className="font-display text-xl font-semibold text-unior-950">{title}</h2>
            <p id={descriptionId} className="mt-1.5 whitespace-pre-wrap text-sm leading-6 text-ink-soft/70">{description}</p>
            {errorMessage && <p role="alert" className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs font-medium leading-5 text-red-800">{errorMessage}</p>}
          </div>
        </div>
      </div>
      <div className="flex justify-end gap-2 bg-paper-50 px-6 py-4">
        <button type="button" autoFocus onClick={onCancel} disabled={busy} className="btn-secondary px-4 py-2 text-xs">
          Cancelar
        </button>
        <button type="button" onClick={onConfirm} disabled={busy} className="btn-danger px-4 py-2 text-xs">
          {busy ? 'Eliminando…' : confirmLabel}
        </button>
      </div>
    </dialog>
  );
}
