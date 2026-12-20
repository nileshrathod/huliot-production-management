import React, { useEffect } from 'react';
import { AlertTriangle, X } from 'lucide-react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  onConfirm,
  onCancel,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px] no-print"
    >
      <div className="surface-card border border-theme rounded-xl w-full max-w-md shadow-xl overflow-hidden">
        <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-3">
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
                destructive
                  ? 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-400'
                  : 'bg-accent-soft text-accent'
              }`}
            >
              <AlertTriangle className="w-5 h-5" />
            </div>
            <h3 id="confirm-dialog-title" className="text-base font-semibold ink-primary">
              {title}
            </h3>
          </div>
          <button
            type="button"
            aria-label="Close dialog"
            onClick={onCancel}
            className="p-1.5 rounded-lg ink-muted hover:ink-primary hover:bg-[var(--surface-hover)] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="px-5 pb-5 text-sm ink-secondary leading-relaxed">{message}</p>

        <div className="flex items-center justify-end gap-2.5 px-5 py-3.5 surface-subtle border-t border-theme">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 min-h-[40px] text-sm font-medium rounded-lg surface-card border border-theme ink-primary hover:bg-[var(--surface-hover)] transition-colors whitespace-nowrap"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`px-4 py-2 min-h-[40px] text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
              destructive
                ? 'bg-red-600 hover:bg-red-700 text-white'
                : 'bg-accent'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
