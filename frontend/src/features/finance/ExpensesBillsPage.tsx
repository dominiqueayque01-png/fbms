import React, { useCallback, useEffect, useState } from 'react';
import { Receipt, CheckCircle2 } from 'lucide-react';
import { ActionModal } from '../../components/ActionModal';
import { ApiError, apiRequest } from '../../lib/api-client';
import { formatPHP } from '../../lib/format';
import { Bill, BusinessUnitCode, Expense } from '../../types/domain';

export function ExpensesBillsPage() {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [bills, setBills] = useState<Bill[]>([]);

  // Expense form
  const [expScope, setExpScope] = useState<'KARINDERYA' | 'SARI_SARI_STORE' | 'SHARED'>('SHARED');
  const [expCategory, setExpCategory] = useState('');
  const [expDesc, setExpDesc] = useState('');
  const [expAmount, setExpAmount] = useState('');

  // Bill form
  const [billScope, setBillScope] = useState<'KARINDERYA' | 'SARI_SARI_STORE' | 'SHARED'>('SHARED');
  const [billName, setBillName] = useState('');
  const [billAmount, setBillAmount] = useState('');
  const [billDue, setBillDue] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [payBillTarget, setPayBillTarget] = useState<Bill | null>(null);

  const loadData = useCallback(async () => {
    setError(null);
    try {
      const [expList, billList] = await Promise.all([
        apiRequest<Expense[]>('/finance/expenses'),
        apiRequest<Bill[]>('/finance/bills'),
      ]);
      setExpenses(expList);
      setBills(billList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load expenses and bills.');
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    try {
      await apiRequest('/finance/expenses', {
        method: 'POST',
        body: {
          allocationScope: expScope === 'SHARED' ? 'SHARED' : 'BUSINESS_UNIT',
          businessUnitCode: expScope === 'SHARED' ? undefined : (expScope as BusinessUnitCode),
          category: expCategory.trim(),
          description: expDesc.trim(),
          amount: Number(expAmount),
          paymentStatus: 'PAID',
        },
      });
      setExpCategory('');
      setExpDesc('');
      setExpAmount('');
      setSuccessMsg('Paid expense recorded and deducted from shared cash pool.');
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to record expense.');
    }
  };

  const handleAddBill = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    try {
      await apiRequest('/finance/bills', {
        method: 'POST',
        body: {
          allocationScope: billScope === 'SHARED' ? 'SHARED' : 'BUSINESS_UNIT',
          businessUnitCode: billScope === 'SHARED' ? undefined : (billScope as BusinessUnitCode),
          billName: billName.trim(),
          amount: Number(billAmount),
          dueDate: billDue || undefined,
        },
      });
      setBillName('');
      setBillAmount('');
      setBillDue('');
      setSuccessMsg('Bill added to configurable bills register.');
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to add bill.');
    }
  };

  const handleConfirmPayBill = async () => {
    if (!payBillTarget) return;
    setError(null);
    try {
      await apiRequest(`/finance/bills/${payBillTarget.id}/pay`, { method: 'POST' });
      setSuccessMsg(
        `Bill "${payBillTarget.billName}" marked PAID and deducted from shared cash pool.`,
      );
      setPayBillTarget(null);
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to pay bill.');
      setPayBillTarget(null);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-white">
          <Receipt className="h-5 w-5" />
        </div>
        <div>
          <h2 className="text-xl font-bold text-slate-900">Expenses &amp; Configurable Bills</h2>
          <p className="text-sm text-slate-600">
            Shared bills and expenses are tagged as SHARED without forced arbitrary splits.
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

      {/* Expenses */}
      <section className="space-y-3">
        <h3 className="text-base font-semibold text-slate-900">Record Paid Expense</h3>
        <form
          onSubmit={handleAddExpense}
          className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-5"
        >
          <select
            value={expScope}
            onChange={(e) =>
              setExpScope(e.target.value as 'KARINDERYA' | 'SARI_SARI_STORE' | 'SHARED')
            }
            className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
          >
            <option value="SHARED">Shared</option>
            <option value="KARINDERYA">Karinderya</option>
            <option value="SARI_SARI_STORE">Sari-Sari Store</option>
          </select>
          <input
            type="text"
            required
            value={expCategory}
            onChange={(e) => setExpCategory(e.target.value)}
            placeholder="Category (e.g., LPG, Supplies)"
            className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
          />
          <input
            type="text"
            required
            value={expDesc}
            onChange={(e) => setExpDesc(e.target.value)}
            placeholder="Description"
            className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
          />
          <input
            type="number"
            step="0.01"
            min="0.01"
            required
            value={expAmount}
            onChange={(e) => setExpAmount(e.target.value)}
            placeholder="Amount (₱)"
            className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
          />
          <button
            type="submit"
            className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
          >
            Record Expense
          </button>
        </form>

        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Scope</th>
                <th className="px-4 py-3">Category &amp; Description</th>
                <th className="px-4 py-3 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {expenses.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-6 text-center text-slate-500">
                    No expenses recorded yet.
                  </td>
                </tr>
              ) : (
                expenses.map((ex) => (
                  <tr key={ex.id}>
                    <td className="px-4 py-3 text-xs text-slate-600">{ex.expenseDate}</td>
                    <td className="px-4 py-3 text-xs font-medium">
                      {ex.businessUnit ? ex.businessUnit.name : 'Shared'}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{ex.category}</p>
                      <p className="text-xs text-slate-500">{ex.description}</p>
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-rose-700">
                      {formatPHP(ex.amount)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Bills Register */}
      <section className="space-y-3">
        <h3 className="text-base font-semibold text-slate-900">Configurable Bills Register</h3>
        <form
          onSubmit={handleAddBill}
          className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-5"
        >
          <select
            value={billScope}
            onChange={(e) =>
              setBillScope(e.target.value as 'KARINDERYA' | 'SARI_SARI_STORE' | 'SHARED')
            }
            className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
          >
            <option value="SHARED">Shared Bill</option>
            <option value="KARINDERYA">Karinderya</option>
            <option value="SARI_SARI_STORE">Sari-Sari Store</option>
          </select>
          <input
            type="text"
            required
            value={billName}
            onChange={(e) => setBillName(e.target.value)}
            placeholder="Bill name (e.g., Electricity)"
            className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
          />
          <input
            type="number"
            step="0.01"
            min="0.01"
            required
            value={billAmount}
            onChange={(e) => setBillAmount(e.target.value)}
            placeholder="Amount (₱)"
            className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
          />
          <input
            type="date"
            value={billDue}
            onChange={(e) => setBillDue(e.target.value)}
            className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
          />
          <button
            type="submit"
            className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
          >
            Add Bill
          </button>
        </form>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {bills.map((b) => (
            <div key={b.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-start justify-between">
                <div>
                  <p className="font-semibold text-slate-900">{b.billName}</p>
                  <p className="text-xs text-slate-500">
                    {b.businessUnit ? b.businessUnit.name : 'Shared'}
                    {b.dueDate ? ` · Due ${b.dueDate}` : ''}
                  </p>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    b.status === 'PAID'
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-amber-50 text-amber-800'
                  }`}
                >
                  {b.status}
                </span>
              </div>
              <div className="mt-3 flex items-center justify-between">
                <span className="text-base font-bold text-slate-900">{formatPHP(b.amount)}</span>
                {b.status === 'UNPAID' && (
                  <button
                    type="button"
                    onClick={() => setPayBillTarget(b)}
                    className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    Mark Paid
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      <ActionModal
        open={Boolean(payBillTarget)}
        title={payBillTarget ? `Mark Bill as Paid — ${payBillTarget.billName}` : ''}
        description={
          payBillTarget
            ? `This will deduct ${formatPHP(payBillTarget.amount)} from the shared cash pool.`
            : undefined
        }
        confirmLabel="Confirm Payment"
        onCancel={() => setPayBillTarget(null)}
        onConfirm={handleConfirmPayBill}
      />
    </div>
  );
}
