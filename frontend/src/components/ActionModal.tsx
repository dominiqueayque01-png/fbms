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
  confirmLabel = 'Confirm',
  danger = false,
  fields = [],
  onCancel,
  onConfirm,
}: ActionModalProps) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      const initial: Record<string, string> = {};
      for (const f of fields) {
        initial[f.name] = f.defaultValue ?? '';
      }
      setValues(initial);
      setSubmitting(false);
    }
  }, [open, fields]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, submitting, onCancel]);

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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="action-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onCancel();
      }}
    >
      <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl ring-1 ring-slate-200 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 id="action-modal-title" className="text-base font-bold text-slate-900">
              {title}
            </h3>
            {description && <p className="mt-1 text-sm text-slate-600">{description}</p>}
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={submitting}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {fields.map((field, idx) => (
            <div key={field.name}>
              <label
                htmlFor={`modal-field-${field.name}`}
                className="block text-xs font-semibold text-slate-700"
              >
                {field.label}
                {field.required && <span className="ml-0.5 text-rose-600">*</span>}
              </label>
              <input
                id={`modal-field-${field.name}`}
                type={field.type ?? 'text'}
                required={field.required}
                min={field.min}
                step={field.step}
                autoFocus={idx === 0}
                value={values[field.name] ?? ''}
                onChange={(e) => setValues((prev) => ({ ...prev, [field.name]: e.target.value }))}
                placeholder={field.placeholder}
                className="mt-1.5 block w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
              />
              {field.helperText && (
                <p className="mt-1 text-xs text-slate-500">{field.helperText}</p>
              )}
            </div>
          ))}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onCancel}
              disabled={submitting}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className={`rounded-xl px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50 ${
                danger ? 'bg-rose-600 hover:bg-rose-700' : 'bg-slate-900 hover:bg-slate-800'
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
