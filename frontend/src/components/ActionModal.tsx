import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';

export interface ModalField {
  name: string;
  label: string;
  type?: 'text' | 'number';
  defaultValue?: string;
  placeholder?: string;
  required?: boolean;
  min?: string;
  step?: string;
  helperText?: string;
}

export interface ActionModalProps {
  open: boolean;
  title: string;
  description?: string;
  confirmLabel?: string;
  danger?: boolean;
  fields?: ModalField[];
  onCancel: () => void;
  onConfirm: (values: Record<string, string>) => void | Promise<void>;
}

export function ActionModal({
  open,
  title,
  description,
  confirmLabel = 'Save',
  danger = false,
  fields = [],
  onCancel,
  onConfirm,
}: ActionModalProps) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    const initial: Record<string, string> = {};
    for (const f of fields) {
      initial[f.name] = f.defaultValue ?? '';
    }
    setValues(initial);
    setSubmitting(false);
  }, [open, fields]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await onConfirm(values);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="action-modal-title"
    >
      <div className="w-full max-w-md rounded-xl border border-line bg-white shadow-[0_12px_32px_rgba(0,0,0,0.12)]">
        <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <h3 id="action-modal-title" className="text-base font-semibold text-ink">
            {title}
          </h3>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg p-1 text-ink-muted hover:bg-surface-subtle hover:text-ink"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 px-5 py-4">
          {description && <p className="text-sm text-ink-muted">{description}</p>}

          {fields.map((field) => (
            <div key={field.name}>
              <label
                htmlFor={`modal-field-${field.name}`}
                className="block text-xs font-medium text-ink"
              >
                {field.label}
              </label>
              <input
                id={`modal-field-${field.name}`}
                type={field.type ?? 'text'}
                required={field.required}
                min={field.min}
                step={field.step}
                placeholder={field.placeholder}
                value={values[field.name] ?? ''}
                onChange={(e) => setValues((prev) => ({ ...prev, [field.name]: e.target.value }))}
                className="mt-1.5 w-full rounded-lg border border-line-strong bg-white px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none"
              />
              {field.helperText && (
                <p className="mt-1 text-xs text-ink-muted">{field.helperText}</p>
              )}
            </div>
          ))}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onCancel}
              disabled={submitting}
              className="rounded-lg border border-line-strong bg-white px-3.5 py-2 text-sm font-medium text-ink hover:bg-surface-subtle"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className={`rounded-lg px-4 py-2 text-sm font-semibold text-white transition-colors duration-150 disabled:opacity-50 ${
                danger ? 'bg-rose-600 hover:bg-rose-700' : 'bg-ink hover:bg-ink/90'
              }`}
            >
              {submitting ? 'Saving…' : confirmLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
