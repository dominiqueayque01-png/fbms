import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Store, Plus, Trash2, CheckCircle2 } from 'lucide-react';
import { ActionModal } from '../../components/ActionModal';
import { SARI_SARI_CATEGORIES } from '../../constants/sari-sari-categories';
import { ApiError, apiRequest } from '../../lib/api-client';
import { formatManilaDateTime, formatPHP } from '../../lib/format';
import { generateIdempotencyKey } from '../../lib/idempotency';
import { DailySalesSummary, ProductWithStock, Sale } from '../../types/domain';
import { useAuth } from '../auth/AuthContext';

interface CartLine {
  productId: string;
  name: string;
  unitCode: string;
  unitPrice: number;
  quantity: number;
}

export function SariSariSalesPage() {
  const { reconnectVersion, liveSyncVersion, connectionStatus } = useAuth();
  const [mode, setMode] = useState<'INDIVIDUAL' | 'DAILY_SUMMARY'>('INDIVIDUAL');
  const [products, setProducts] = useState<ProductWithStock[]>([]);
  const [recentSales, setRecentSales] = useState<Sale[]>([]);
  const [summaries, setSummaries] = useState<DailySalesSummary[]>([]);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [amountReceived, setAmountReceived] = useState('');
  const [customerRef, setCustomerRef] = useState('');
  const [pendingIdempotencyKey, setPendingIdempotencyKey] = useState<string | null>(null);

  // Daily summary form
  const todayStr = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' });
  const [summaryDate, setSummaryDate] = useState(todayStr);
  const [reconciliationMode, setReconciliationMode] = useState<
    'SUMMARY_ONLY_DAY' | 'ADDITIONAL_UNITEMIZED'
  >('SUMMARY_ONLY_DAY');
  const [summarySales, setSummarySales] = useState('');
  const [summaryCollections, setSummaryCollections] = useState('');
  const [summaryNotes, setSummaryNotes] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [paymentTarget, setPaymentTarget] = useState<Sale | null>(null);
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const loadData = useCallback(async () => {
    setError(null);
    try {
      const [prodList, saleList, summaryList] = await Promise.all([
        apiRequest<ProductWithStock[]>('/products?businessUnit=SARI_SARI_STORE'),
        apiRequest<Sale[]>('/sales?businessUnit=SARI_SARI_STORE'),
        apiRequest<DailySalesSummary[]>('/sales/sari-sari/daily-summaries'),
      ]);
      setProducts(prodList);
      setRecentSales(saleList);
      setSummaries(summaryList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load Sari-Sari sales.');
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData, reconnectVersion, liveSyncVersion]);

  const cartTotal = useMemo(
    () => cart.reduce((sum, l) => sum + l.unitPrice * l.quantity, 0),
    [cart],
  );

  const visibleProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      const catMatch =
        selectedCategory === 'ALL' || (p.category || 'Uncategorized') === selectedCategory;
      const searchMatch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        (p.category && p.category.toLowerCase().includes(q));
      return catMatch && searchMatch;
    });
  }, [products, selectedCategory, searchQuery]);

  const saleCategories = useMemo(() => {
    const set = new Set<string>();
    for (const c of SARI_SARI_CATEGORIES) set.add(c.value);
    for (const p of products) {
      if (p.category) set.add(p.category);
    }
    return Array.from(set);
  }, [products]);

  const addToCart = (p: ProductWithStock) => {
    setCart((prev) => {
      const existing = prev.find((l) => l.productId === p.id);
      if (existing) {
        return prev.map((l) => (l.productId === p.id ? { ...l, quantity: l.quantity + 1 } : l));
      }
      return [
        ...prev,
        {
          productId: p.id,
          name: p.name,
          unitCode: p.baseUnit.code,
          unitPrice: Number(p.sellingPrice),
          quantity: 1,
        },
      ];
    });
  };

  const updateQty = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((l) => (l.productId === productId ? { ...l, quantity: l.quantity + delta } : l))
        .filter((l) => l.quantity > 0),
    );
  };

  const handleSaveIndividualSale = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) return;
    if (connectionStatus === 'offline') {
      setError('Device is offline. Transaction was NOT saved — reconnect and retry.');
      return;
    }
    setSubmitting(true);
    setError(null);
    setSuccessMsg(null);
    const idempotencyKey = pendingIdempotencyKey ?? generateIdempotencyKey();
    setPendingIdempotencyKey(idempotencyKey);
    try {
      const received = amountReceived.trim() === '' ? cartTotal : Number(amountReceived);
      const created = await apiRequest<Sale>('/sales/sari-sari', {
        method: 'POST',
        idempotencyKey,
        body: {
          items: cart.map((l) => ({ inventoryItemId: l.productId, quantity: l.quantity })),
          amountReceived: received,
          customerReference: customerRef.trim() || undefined,
        },
      });
      setCart([]);
      setAmountReceived('');
      setCustomerRef('');
      setPendingIdempotencyKey(null);
      setSuccessMsg(
        `Sari-Sari sale saved (${formatPHP(created.totalAmount)} · ${created.paymentStatus}). Product stock updated.`,
      );
      await loadData();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? `NOT SAVED: ${err.message} (Safe to retry — duplicate protection active.)`
          : 'NOT SAVED: Failed to save Sari-Sari sale.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveDailySummary = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setSuccessMsg(null);
    try {
      await apiRequest('/sales/sari-sari/daily-summary', {
        method: 'POST',
        body: {
          businessDate: summaryDate,
          reconciliationMode,
          totalSalesAmount: Number(summarySales),
          totalCollectionsAmount: Number(summaryCollections),
          notes: summaryNotes.trim() || undefined,
        },
      });
      setSummarySales('');
      setSummaryCollections('');
      setSummaryNotes('');
      setSuccessMsg('Daily sales summary saved (product-level inventory not deducted).');
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to save daily summary.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmPayment = async (values: Record<string, string>) => {
    if (!paymentTarget) return;
    const amount = Number(values.amount);
    if (!Number.isFinite(amount) || amount <= 0) return;
    setError(null);
    try {
      await apiRequest(`/sales/${paymentTarget.id}/payments`, {
        method: 'POST',
        idempotencyKey: generateIdempotencyKey(),
        body: { amount },
      });
      setSuccessMsg(`Payment of ${formatPHP(amount)} recorded.`);
      setPaymentTarget(null);
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to record payment.');
      setPaymentTarget(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sarisari-100 text-sarisari-700">
            <Store className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-slate-900">Sari-Sari Store Sales</h2>
            <p className="text-sm text-slate-600">
              Individual transactions (deducts stock) or Daily Summary (no stock deduction)
            </p>
          </div>
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
          <button
            type="button"
            onClick={() => setMode('INDIVIDUAL')}
            className={`rounded-lg px-4 py-2 text-sm font-semibold ${
              mode === 'INDIVIDUAL' ? 'bg-sarisari-600 text-white' : 'text-slate-600'
            }`}
          >
            Individual Sale
          </button>
          <button
            type="button"
            onClick={() => setMode('DAILY_SUMMARY')}
            className={`rounded-lg px-4 py-2 text-sm font-semibold ${
              mode === 'DAILY_SUMMARY' ? 'bg-sarisari-600 text-white' : 'text-slate-600'
            }`}
          >
            Daily Summary
          </button>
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

      {mode === 'INDIVIDUAL' ? (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-3 lg:col-span-2">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search product (e.g., shampoo, sabon, biscuit, candy, cigarette)…"
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm"
            />

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setSelectedCategory('ALL')}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                  selectedCategory === 'ALL'
                    ? 'bg-sarisari-600 text-white'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                All ({products.length})
              </button>
              {saleCategories.map((cat) => {
                const count = products.filter((p) => p.category === cat).length;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                      selectedCategory === cat
                        ? 'bg-sarisari-600 text-white'
                        : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {cat}
                    {count > 0 ? ` (${count})` : ''}
                  </button>
                );
              })}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {visibleProducts.length === 0 ? (
                <p className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500 sm:col-span-2">
                  {products.length === 0
                    ? 'No products yet. Add products under Sari-Sari Store → Products first.'
                    : 'No products match this category or search.'}
                </p>
              ) : (
                visibleProducts.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => addToCart(p)}
                    className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm hover:border-sarisari-600/50 hover:bg-sarisari-50/40"
                  >
                    <div>
                      {p.category && (
                        <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
                          {p.category}
                        </p>
                      )}
                      <p className="font-semibold text-slate-900">{p.name}</p>
                      <p className="text-xs text-slate-500">
                        Stock: {Number(p.currentStockBase)} {p.baseUnit.code}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-xl bg-sarisari-50 px-3 py-1.5 text-sm font-bold text-sarisari-700">
                      <Plus className="h-3.5 w-3.5" />
                      {formatPHP(p.sellingPrice)}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>

          <form
            onSubmit={handleSaveIndividualSale}
            className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <div>
              <h3 className="text-base font-semibold text-slate-900">Sale Basket</h3>
              {cart.length === 0 ? (
                <p className="mt-4 rounded-xl bg-slate-50 p-4 text-center text-sm text-slate-500">
                  Tap products to add to basket.
                </p>
              ) : (
                <ul className="mt-3 divide-y divide-slate-100">
                  {cart.map((line) => (
                    <li key={line.productId} className="flex items-center justify-between py-2.5">
                      <div>
                        <p className="text-sm font-medium text-slate-900">{line.name}</p>
                        <p className="text-xs text-slate-500">
                          {formatPHP(line.unitPrice)} / {line.unitCode}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => updateQty(line.productId, -1)}
                          className="h-8 w-8 rounded-lg border border-slate-300 font-bold"
                        >
                          −
                        </button>
                        <span className="w-7 text-center text-sm font-semibold">
                          {line.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateQty(line.productId, 1)}
                          className="h-8 w-8 rounded-lg border border-slate-300 font-bold"
                        >
                          +
                        </button>
                        <button
                          type="button"
                          onClick={() => updateQty(line.productId, -line.quantity)}
                          className="ml-1 text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="mt-5 space-y-3 border-t border-slate-200 pt-4">
              <div className="flex items-center justify-between text-lg font-bold text-slate-900">
                <span>Total</span>
                <span>{formatPHP(cartTotal)}</span>
              </div>
              <input
                type="number"
                step="0.01"
                min="0"
                value={amountReceived}
                onChange={(e) => setAmountReceived(e.target.value)}
                placeholder={`Amount received (default ${cartTotal.toFixed(2)})`}
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
              />
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-medium text-slate-500">Buyer tag:</span>
                  {(
                    [
                      ['', 'Customer'],
                      ['Family', 'Family'],
                      ['Karinderya', 'Karinderya'],
                    ] as const
                  ).map(([tagVal, label]) => (
                    <button
                      key={label}
                      type="button"
                      onClick={() => setCustomerRef(tagVal)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                        customerRef === tagVal
                          ? 'bg-sarisari-600 text-white'
                          : 'border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  value={customerRef}
                  onChange={(e) => setCustomerRef(e.target.value)}
                  placeholder="Buyer / customer note (optional)"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={cart.length === 0 || submitting}
                className="w-full rounded-xl bg-sarisari-600 px-4 py-3 text-base font-semibold text-white hover:bg-sarisari-700 disabled:opacity-50"
              >
                {submitting ? 'Saving…' : 'Save Sari-Sari Sale'}
              </button>
            </div>
          </form>
        </div>
      ) : (
        <form
          onSubmit={handleSaveDailySummary}
          className="max-w-xl space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900">
            Daily sales summaries do <strong>not</strong> deduct product-level inventory. The system
            prevents double counting if itemized sales already exist for the selected date.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-600">Business Date</label>
              <input
                type="date"
                required
                value={summaryDate}
                onChange={(e) => setSummaryDate(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">
                Reconciliation Mode
              </label>
              <select
                value={reconciliationMode}
                onChange={(e) =>
                  setReconciliationMode(
                    e.target.value as 'SUMMARY_ONLY_DAY' | 'ADDITIONAL_UNITEMIZED',
                  )
                }
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
              >
                <option value="SUMMARY_ONLY_DAY">Summary-only day (no itemized sales)</option>
                <option value="ADDITIONAL_UNITEMIZED">Additional unitemized sales only</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">Total Sales (₱)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={summarySales}
                onChange={(e) => setSummarySales(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">
                Total Collections Received (₱)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={summaryCollections}
                onChange={(e) => setSummaryCollections(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
              />
            </div>
          </div>
          <textarea
            rows={2}
            value={summaryNotes}
            onChange={(e) => setSummaryNotes(e.target.value)}
            placeholder="Notes (optional)"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            disabled={submitting}
            className="rounded-xl bg-sarisari-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-sarisari-700 disabled:opacity-50"
          >
            Save Daily Summary
          </button>
        </form>
      )}

      {/* Recent Itemized Sales & Daily Summaries */}
      <section className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="mb-3 text-base font-semibold text-slate-900">Recent Individual Sales</h3>
          <div className="space-y-2">
            {recentSales.length === 0 ? (
              <p className="text-sm text-slate-500">No individual Sari-Sari sales yet.</p>
            ) : (
              recentSales.slice(0, 10).map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 p-3 text-sm"
                >
                  <div>
                    <p className="font-semibold text-slate-900">{formatPHP(s.totalAmount)}</p>
                    <p className="text-xs text-slate-500">{formatManilaDateTime(s.soldAt)}</p>
                  </div>
                  <div className="text-right">
                    <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-medium text-slate-700 ring-1 ring-slate-200">
                      {s.paymentStatus}
                    </span>
                    {s.status === 'ACTIVE' && Number(s.outstandingBalance) > 0 && (
                      <button
                        type="button"
                        onClick={() => setPaymentTarget(s)}
                        className="ml-2 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white"
                      >
                        + Pay ({formatPHP(s.outstandingBalance)})
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="mb-3 text-base font-semibold text-slate-900">Recorded Daily Summaries</h3>
          <div className="space-y-2">
            {summaries.length === 0 ? (
              <p className="text-sm text-slate-500">No daily summaries recorded yet.</p>
            ) : (
              summaries.map((sum) => (
                <div
                  key={sum.id}
                  className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 p-3 text-sm"
                >
                  <div>
                    <p className="font-semibold text-slate-900">{sum.businessDate}</p>
                    <p className="text-xs text-slate-500">{sum.reconciliationMode}</p>
                  </div>
                  <div className="text-right text-xs">
                    <p className="font-semibold text-slate-900">
                      Sales: {formatPHP(sum.totalSalesAmount)}
                    </p>
                    <p className="text-emerald-700">
                      Collected: {formatPHP(sum.totalCollectionsAmount)}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      <ActionModal
        open={Boolean(paymentTarget)}
        title="Record Additional Payment"
        description={
          paymentTarget
            ? `Remaining balance: ${formatPHP(paymentTarget.outstandingBalance)}`
            : undefined
        }
        confirmLabel="Record Payment"
        fields={
          paymentTarget
            ? [
                {
                  name: 'amount',
                  label: 'Payment Amount (₱)',
                  type: 'number',
                  defaultValue: paymentTarget.outstandingBalance,
                  min: '0.01',
                  step: '0.01',
                  required: true,
                },
              ]
            : []
        }
        onCancel={() => setPaymentTarget(null)}
        onConfirm={handleConfirmPayment}
      />
    </div>
  );
}
