import { useMemo, useState } from 'react';
import { Check, Copy, FileDown, X } from 'lucide-react';
import { formatPHP } from '../../lib/format';

export interface InvoiceLineItem {
  id?: string;
  name: string;
  budgetAmount: string;
  isBought?: boolean;
  isAlwaysInList?: boolean;
  notes?: string | null;
}

interface GroceryReceiptModalProps {
  open: boolean;
  items: InvoiceLineItem[];
  fareAmount: number;
  preparedBy?: string | null;
  cashPoolBalance: number | null;
  timestampLabel?: string;
  readOnlyHistory?: boolean;
  onClose: () => void;
  onCompleteTrip?: (action: 'copied' | 'printed') => Promise<void>;
}

type ReceiptScope = 'ALL' | 'TO_BUY' | 'BOUGHT';

export function GroceryReceiptModal({
  open,
  items,
  fareAmount,
  preparedBy,
  cashPoolBalance,
  timestampLabel,
  readOnlyHistory = false,
  onClose,
  onCompleteTrip,
}: GroceryReceiptModalProps) {
  const [scope, setScope] = useState<ReceiptScope>('ALL');
  const [copied, setCopied] = useState(false);

  const filteredItems = useMemo(() => {
    if (readOnlyHistory) return items;
    const list = items.filter((item) => {
      if (scope === 'TO_BUY') return !item.isBought;
      if (scope === 'BOUGHT') return Boolean(item.isBought);
      return true;
    });
    return [...list].sort((a, b) => Number(Boolean(a.isBought)) - Number(Boolean(b.isBought)));
  }, [items, scope, readOnlyHistory]);

  const totals = useMemo(() => {
    let itemsCents = 0;
    let boughtCents = 0;
    for (const item of filteredItems) {
      const cents = Math.round((Number(item.budgetAmount) || 0) * 100);
      itemsCents += cents;
      if (item.isBought) {
        boughtCents += cents;
      }
    }
    const fareCents = Math.round((fareAmount || 0) * 100);
    return {
      itemsSubtotal: itemsCents / 100,
      fare: fareCents / 100,
      grandTotal: (itemsCents + fareCents) / 100,
      bought: boughtCents / 100,
      remaining: (itemsCents - boughtCents) / 100,
    };
  }, [filteredItems, fareAmount]);

  if (!open) return null;

  const displayTime =
    timestampLabel ??
    new Date().toLocaleString('en-PH', {
      timeZone: 'Asia/Manila',
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });

  const scopeTitle = readOnlyHistory
    ? 'BALINTAWAK GROCERY INVOICE (SAVED)'
    : scope === 'ALL'
      ? 'BALINTAWAK GROCERY INVOICE'
      : scope === 'TO_BUY'
        ? 'BALINTAWAK SHOPPING INVOICE'
        : 'BALINTAWAK BOUGHT INVOICE';

  const handleCopyText = async () => {
    const lines: string[] = [
      '==============================',
      `   ${scopeTitle}`,
      `   ${displayTime}`,
      preparedBy ? `   Prepared by: ${preparedBy}` : '',
      '------------------------------',
      ...filteredItems.map((it, idx) => {
        const mark = it.isBought ? '[x]' : '[ ]';
        const noteStr = it.notes ? ` (${it.notes})` : '';
        return `${idx + 1}. ${mark} ${it.name}${noteStr} - ${formatPHP(it.budgetAmount)}`;
      }),
      '------------------------------',
      `Items: ${filteredItems.length}`,
      `Ingredients Subtotal: ${formatPHP(totals.itemsSubtotal)}`,
      totals.fare > 0 ? `Fare (Pamasahe): ${formatPHP(totals.fare)}` : '',
      `TOTAL BUDGET: ${formatPHP(totals.grandTotal)}`,
    ].filter(Boolean);

    if (!readOnlyHistory && scope === 'ALL' && totals.bought > 0) {
      lines.push(`Already Bought: ${formatPHP(totals.bought)}`);
      lines.push(`Remaining Ingredients: ${formatPHP(totals.remaining)}`);
    }

    if (cashPoolBalance !== null) {
      const diff = cashPoolBalance - totals.grandTotal;
      lines.push(`Cash Pool: ${formatPHP(cashPoolBalance)}`);
      lines.push(
        diff >= 0
          ? `Cash Left After: ${formatPHP(diff)}`
          : `Short By: ${formatPHP(Math.abs(diff))}`,
      );
    }

    lines.push('==============================');

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = lines.join('\n');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }

    setCopied(true);
    if (!readOnlyHistory && onCompleteTrip) {
      await onCompleteTrip('copied');
      window.setTimeout(() => {
        setCopied(false);
        onClose();
      }, 700);
    } else {
      window.setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleMakePdf = async () => {
    window.print();
    if (!readOnlyHistory && onCompleteTrip) {
      await onCompleteTrip('printed');
      onClose();
    }
  };

  const cashAfter = cashPoolBalance !== null ? cashPoolBalance - totals.grandTotal : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 print:static print:block print:bg-white print:p-0"
      role="dialog"
      aria-modal="true"
      aria-label="Balintawak Grocery Invoice"
    >
      <div className="flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-2xl bg-white shadow-2xl print:max-h-none print:max-w-none print:rounded-none print:shadow-none">
        {/* Top Controls (hidden when printing) */}
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 print:hidden">
          {readOnlyHistory ? (
            <span className="text-xs font-semibold text-slate-700">Saved Grocery Invoice</span>
          ) : (
            <div className="flex items-center gap-1.5">
              {(
                [
                  ['ALL', 'All'],
                  ['TO_BUY', 'To Buy'],
                  ['BOUGHT', 'Bought'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setScope(key)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                    scope === key
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            aria-label="Close invoice"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Invoice Paper Area */}
        <div className="overflow-y-auto p-5 print:overflow-visible print:p-2">
          <div className="mx-auto max-w-sm rounded-xl border border-dashed border-slate-300 bg-slate-50/60 p-5 font-mono text-xs text-slate-900 print:max-w-full print:border-slate-400 print:bg-white">
            {/* Header */}
            <div className="text-center">
              <p className="text-sm font-bold tracking-wide">FBMS · KARINDERYA</p>
              <p className="mt-0.5 text-[11px] font-semibold tracking-wider text-slate-700">
                {scopeTitle}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">{displayTime}</p>
              {preparedBy && (
                <p className="text-[11px] text-slate-500">Prepared by: {preparedBy}</p>
              )}
            </div>

            <div className="my-3 border-t border-dashed border-slate-400" />

            {/* Column Header */}
            <div className="flex justify-between text-[11px] font-bold uppercase text-slate-600">
              <span>Ingredient</span>
              <span>Budget</span>
            </div>

            <div className="my-2 border-t border-dashed border-slate-300" />

            {/* Line Items */}
            {filteredItems.length === 0 ? (
              <p className="py-4 text-center text-slate-500">No items in this invoice.</p>
            ) : (
              <ul className="space-y-2">
                {filteredItems.map((item, idx) => (
                  <li
                    key={item.id ?? `${item.name}-${idx}`}
                    className="flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0 flex-1">
                      <p className={item.isBought ? 'text-slate-500' : 'font-semibold'}>
                        {idx + 1}. {item.isBought ? '[✓] ' : '[ ] '}
                        {item.name}
                      </p>
                      {item.notes && (
                        <p className="pl-4 text-[10px] text-slate-500">Note: {item.notes}</p>
                      )}
                    </div>
                    <span className="shrink-0 font-semibold tabular-nums">
                      {formatPHP(item.budgetAmount)}
                    </span>
                  </li>
                ))}
              </ul>
            )}

            <div className="my-3 border-t border-dashed border-slate-400" />

            {/* Totals */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-[11px] text-slate-600">
                <span>Total Items</span>
                <span>{filteredItems.length}</span>
              </div>
              <div className="flex justify-between text-[11px] text-slate-700">
                <span>Ingredients Subtotal</span>
                <span className="tabular-nums">{formatPHP(totals.itemsSubtotal)}</span>
              </div>
              <div className="flex justify-between text-[11px] text-slate-700">
                <span>Fare (Pamasahe)</span>
                <span className="tabular-nums">{formatPHP(totals.fare)}</span>
              </div>
              {!readOnlyHistory && scope === 'ALL' && totals.bought > 0 && (
                <>
                  <div className="flex justify-between text-[11px] text-emerald-700">
                    <span>Already Bought</span>
                    <span className="tabular-nums">{formatPHP(totals.bought)}</span>
                  </div>
                  <div className="flex justify-between text-[11px] text-amber-700">
                    <span>Remaining Ingredients</span>
                    <span className="tabular-nums">{formatPHP(totals.remaining)}</span>
                  </div>
                </>
              )}
              <div className="flex justify-between border-t border-dashed border-slate-300 pt-2 text-sm font-bold">
                <span>TOTAL BUDGET</span>
                <span className="tabular-nums">{formatPHP(totals.grandTotal)}</span>
              </div>

              {cashPoolBalance !== null && cashAfter !== null && (
                <div className="mt-2 space-y-1 border-t border-dashed border-slate-300 pt-2 text-[11px]">
                  <div className="flex justify-between text-slate-600">
                    <span>Shared Cash Pool</span>
                    <span className="tabular-nums">{formatPHP(cashPoolBalance)}</span>
                  </div>
                  <div
                    className={`flex justify-between font-semibold ${
                      cashAfter >= 0 ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    <span>{cashAfter >= 0 ? 'Cash Left After' : 'Short By'}</span>
                    <span className="tabular-nums">{formatPHP(Math.abs(cashAfter))}</span>
                  </div>
                </div>
              )}
            </div>

            <div className="my-3 border-t border-dashed border-slate-400" />
            <p className="text-center text-[10px] text-slate-500">
              Balintawak Market List · Estimated Budget Invoice
            </p>
          </div>
        </div>

        {/* Footer Actions (hidden when printing) */}
        <div className="space-y-2 border-t border-slate-200 bg-slate-50 px-4 py-3 print:hidden">
          {!readOnlyHistory && (
            <p className="text-[11px] text-slate-500">
              Making a PDF or copying saves this invoice in <strong>Recent Grocery Lists</strong>{' '}
              for today and clears one-time items from the table (<strong>★ Always</strong> items
              stay).
            </p>
          )}
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => void handleCopyText()}
              disabled={filteredItems.length === 0 && totals.fare <= 0}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4 text-emerald-600" />
                  Copied!
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  Copy Text
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => void handleMakePdf()}
              disabled={filteredItems.length === 0 && totals.fare <= 0}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              <FileDown className="h-4 w-4" />
              {readOnlyHistory ? 'Re-print PDF' : 'Make PDF Invoice'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
