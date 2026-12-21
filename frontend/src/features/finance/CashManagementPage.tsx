import React, { useCallback, useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { ApiError, apiRequest } from '../../lib/api-client';
import { formatManilaDateTime, formatPHP } from '../../lib/format';
import { DailyCashClosing, SharedCashSummary } from '../../types/domain';

export function CashManagementPage() {
  const [summary, setSummary] = useState<SharedCashSummary | null>(null);
  const [closings, setClosings] = useState<DailyCashClosing[]>([]);

  // Opening balance form
  const [openingAmount, setOpeningAmount] = useState('');

  // Daily closing form
  const todayStr = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' });
  const [closingDate, setClosingDate] = useState(todayStr);
  const [countedCash, setCountedCash] = useState('');
  const [discrepancyNote, setDiscrepancyNote] = useState('');
  const [savingsAlloc, setSavingsAlloc] = useState('1000');
  const [groceryAlloc, setGroceryAlloc] = useState('0');
  const [billsAlloc, setBillsAlloc] = useState('0');

  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setError(null);
    try {
      const [sum, closingList] = await Promise.all([
        apiRequest<SharedCashSummary>('/finance/cash/summary'),
        apiRequest<DailyCashClosing[]>('/finance/closings'),
      ]);
      setSummary(sum);
      setClosings(closingList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load shared cash summary.');
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleOpeningBalance = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    try {
      await apiRequest('/finance/cash/opening-balance', {
        method: 'POST',
        body: { amount: Number(openingAmount) },
      });
      setOpeningAmount('');
      setSuccessMsg('Opening cash pool balance recorded.');
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to record opening balance.');
    }
  };

  const handleCompleteClosing = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    try {
      await apiRequest('/finance/closings', {
        method: 'POST',
        body: {
          closingDate,
          countedCashBalance: Number(countedCash),
          discrepancyExplanation: discrepancyNote.trim() || undefined,
          savingsAllocated: Number(savingsAlloc || 0),
          groceryAllocated: Number(groceryAlloc || 0),
          billsAllocated: Number(billsAlloc || 0),
        },
      });
      setCountedCash('');
      setDiscrepancyNote('');
      setSuccessMsg(
        'Daily cash closing saved. Remaining working capital carries forward to tomorrow.',
      );
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to complete daily closing.');
    }
  };

  return (
    <div className="space-y-8">
      <h1 className="text-xl font-bold tracking-tight text-ink">Cash</h1>

      {error && (
        <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800">
          {error}
        </div>
      )}
      {successMsg && (
        <div role="status" className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800">
          <Check className="h-4 w-4 shrink-0" />
          {successMsg}
        </div>
      )}

      {/* Ruled Cash Strip */}
      {summary && (
        <div className="grid divide-y divide-line overflow-hidden rounded-xl border border-line bg-white sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <div className="p-4">
            <p className="text-xs font-medium text-ink-muted">Cash Pool</p>
            <p className="mt-1 text-2xl font-bold text-ink tabular-nums">
              {formatPHP(summary.physicalCashBalance)}
            </p>
          </div>
          <div className="p-4">
            <p className="text-xs font-medium text-ink-muted">Earmarked</p>
            <p className="mt-1 text-2xl font-bold text-ink tabular-nums">
              {formatPHP(summary.earmarkedInPool.total)}
            </p>
          </div>
          <div className="p-4">
            <p className="text-xs font-medium text-ink-muted">Working Cash</p>
            <p className="mt-1 text-2xl font-bold text-emerald-700 tabular-nums">
              {formatPHP(summary.unallocatedWorkingCash)}
            </p>
          </div>
        </div>
      )}

      {/* Opening Balance Entry */}
      <form
        onSubmit={handleOpeningBalance}
        className="flex flex-wrap items-center gap-2.5 rounded-xl border border-line bg-white p-4"
      >
        <span className="text-xs font-semibold text-ink">Add Cash</span>
        <input
          type="number"
          step="0.01"
          min="0.01"
          required
          value={openingAmount}
          onChange={(e) => setOpeningAmount(e.target.value)}
          placeholder="Amount (₱)"
          className="rounded-lg border border-line-strong px-3 py-2 text-sm"
        />
        <button
          type="submit"
          className="rounded-lg bg-ink px-4 py-2 text-xs font-semibold text-white hover:bg-ink/90"
        >
          Save
        </button>
      </form>

      {/* Daily Closing Form */}
      <form
        onSubmit={handleCompleteClosing}
        className="space-y-4 rounded-xl border border-line bg-white p-5"
      >
        <h2 className="text-sm font-semibold text-ink">Daily Closing</h2>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="block text-xs font-medium text-slate-600">Closing Date</label>
            <input
              type="date"
              required
              value={closingDate}
              onChange={(e) => setClosingDate(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">
              Actual Counted Cash (Expected: {formatPHP(summary?.physicalCashBalance ?? 0)})
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              required
              value={countedCash}
              onChange={(e) => setCountedCash(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">
              Discrepancy Explanation (if any)
            </label>
            <input
              type="text"
              value={discrepancyNote}
              onChange={(e) => setDiscrepancyNote(e.target.value)}
              placeholder="Optional"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">
              1. Savings Allocation (₱)
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={savingsAlloc}
              onChange={(e) => setSavingsAlloc(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">
              2. Next Grocery Fund (₱)
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={groceryAlloc}
              onChange={(e) => setGroceryAlloc(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">
              3. Monthly Bills Fund (₱)
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={billsAlloc}
              onChange={(e) => setBillsAlloc(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <button
          type="submit"
          className="rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
        >
          Complete Daily Closing
        </button>
      </form>

      {/* Closing History & Recent Cash Transactions */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="mb-3 text-base font-semibold text-slate-900">Daily Closings History</h3>
          <div className="space-y-2">
            {closings.length === 0 ? (
              <p className="text-sm text-slate-500">No daily closings completed yet.</p>
            ) : (
              closings.map((c) => (
                <div
                  key={c.id}
                  className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs"
                >
                  <div className="flex justify-between font-semibold text-slate-900">
                    <span>{c.closingDate}</span>
                    <span>Carry-Forward: {formatPHP(c.closingWorkingCapital)}</span>
                  </div>
                  <p className="mt-1 text-slate-600">
                    Expected: {formatPHP(c.expectedCashBalance)} · Counted:{' '}
                    {formatPHP(c.countedCashBalance)} · Diff: {formatPHP(c.discrepancyAmount)}
                  </p>
                  <p className="mt-0.5 text-slate-500">
                    Savings: {formatPHP(c.savingsAllocated)} · Grocery:{' '}
                    {formatPHP(c.groceryAllocated)} · Bills: {formatPHP(c.billsAllocated)}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="mb-3 text-base font-semibold text-slate-900">Recent Cash Ledger</h3>
          <div className="space-y-2">
            {(summary?.recentTransactions ?? []).length === 0 ? (
              <p className="text-sm text-slate-500">No cash transactions yet.</p>
            ) : (
              summary?.recentTransactions.slice(0, 12).map((tx) => (
                <div
                  key={tx.id}
                  className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-xs"
                >
                  <div>
                    <p className="font-semibold text-slate-800">{tx.category}</p>
                    <p className="text-slate-500">{formatManilaDateTime(tx.occurredAt)}</p>
                  </div>
                  <span
                    className={`font-bold ${
                      tx.direction === 'IN' ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    {tx.direction === 'IN' ? '+' : '−'}
                    {formatPHP(tx.amount)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
