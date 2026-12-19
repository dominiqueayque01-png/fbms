import React, { useCallback, useEffect, useState } from 'react';
import { ArrowRightLeft, CheckCircle2 } from 'lucide-react';
import { ApiError, apiRequest } from '../../lib/api-client';
import { formatPHP } from '../../lib/format';
import { InternalConsumption, ProductWithStock } from '../../types/domain';

export function InternalConsumptionPage() {
  const [items, setItems] = useState<ProductWithStock[]>([]);
  const [records, setRecords] = useState<InternalConsumption[]>([]);
  const [inventoryItemId, setInventoryItemId] = useState('');
  const [destinationPurpose, setDestinationPurpose] = useState<
    'KARINDERYA_COOKING' | 'KARINDERYA_CLEANING' | 'HOUSEHOLD_WITHDRAWAL' | 'OTHER_INTERNAL'
  >('KARINDERYA_COOKING');
  const [quantityBase, setQuantityBase] = useState('1');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setError(null);
    try {
      const [stockList, icList] = await Promise.all([
        apiRequest<ProductWithStock[]>('/inventory/stock'),
        apiRequest<InternalConsumption[]>('/internal-consumptions'),
      ]);
      setItems(stockList);
      setRecords(icList);
      if (stockList.length > 0 && !inventoryItemId) {
        setInventoryItemId(stockList[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load internal consumption.');
    }
  }, [inventoryItemId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inventoryItemId) return;
    setSubmitting(true);
    setError(null);
    setSuccessMsg(null);
    try {
      await apiRequest('/internal-consumptions', {
        method: 'POST',
        body: {
          inventoryItemId,
          destinationPurpose,
          quantityBase: Number(quantityBase),
          notes: notes.trim() || undefined,
        },
      });
      setNotes('');
      setQuantityBase('1');
      setSuccessMsg('Internal consumption recorded. Stock deducted without creating a sale.');
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to record internal consumption.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-white">
          <ArrowRightLeft className="h-5 w-5" />
        </div>
        <div>
          <h2 className="text-xl font-bold text-slate-900">Internal Consumption &amp; Transfers</h2>
          <p className="text-sm text-slate-600">
            Track Sari-Sari items used for Karinderya cooking/cleaning or household use without
            creating fictitious sales.
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}
      {successMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {successMsg}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-5"
      >
        <select
          value={inventoryItemId}
          onChange={(e) => setInventoryItemId(e.target.value)}
          className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
        >
          {items.map((it) => (
            <option key={it.id} value={it.id}>
              {it.name} (Stock: {Number(it.currentStockBase)} {it.baseUnit.code})
            </option>
          ))}
        </select>

        <select
          value={destinationPurpose}
          onChange={(e) =>
            setDestinationPurpose(
              e.target.value as
                | 'KARINDERYA_COOKING'
                | 'KARINDERYA_CLEANING'
                | 'HOUSEHOLD_WITHDRAWAL'
                | 'OTHER_INTERNAL',
            )
          }
          className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
        >
          <option value="KARINDERYA_COOKING">Karinderya — Cooking (Ingredient Cost)</option>
          <option value="KARINDERYA_CLEANING">Karinderya — Cleaning (Operating Expense)</option>
          <option value="HOUSEHOLD_WITHDRAWAL">Household / Personal (Owner Withdrawal)</option>
          <option value="OTHER_INTERNAL">Other Internal Use</option>
        </select>

        <input
          type="number"
          step="0.0001"
          min="0.0001"
          required
          value={quantityBase}
          onChange={(e) => setQuantityBase(e.target.value)}
          placeholder="Qty (base units)"
          className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
        />

        <input
          type="text"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Notes (e.g., Ginisa mix for lunch)"
          className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
        />

        <button
          type="submit"
          disabled={!inventoryItemId || submitting}
          className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
        >
          Record Transfer
        </button>
      </form>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
          <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3">Item &amp; Qty</th>
              <th className="px-4 py-3">Purpose</th>
              <th className="px-4 py-3">Classification</th>
              <th className="px-4 py-3 text-right">Cost Basis</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {records.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                  No internal consumptions recorded yet.
                </td>
              </tr>
            ) : (
              records.map((r) => (
                <tr key={r.id}>
                  <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-600">
                    {r.consumptionDate}
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-900">
                    {r.inventoryItem.name} ({Number(r.quantityBase)} {r.inventoryItem.baseUnit.code}
                    )
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">{r.destinationPurpose}</td>
                  <td className="px-4 py-3">
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-xs text-slate-700">
                      {r.accountingClassification}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right font-semibold text-slate-900">
                    {formatPHP(r.totalCost)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
