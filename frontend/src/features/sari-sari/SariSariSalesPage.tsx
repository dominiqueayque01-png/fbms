import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Plus, Search, Trash2 } from 'lucide-react';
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

  const todayStr = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' });
  const [summaryDate, setSummaryDate] = useState(todayStr);
  const [reconciliationMode, setReconciliationMode] = useState<
    'SUMMARY_ONLY_DAY' | 'ADDITIONAL_UNITEMIZED'
  >('SUMMARY_ONLY_DAY');
  const [summarySales, setSummarySales] = useState('');
  const [summaryCollections, setSummaryCollections] = useState('');
  const [summaryNotes, setSummaryNotes] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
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
      setError(err instanceof Error ? err.message : 'Failed to load sales.');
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
    setNotice(null);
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
      setError('Offline. Reconnect and retry.');
      return;
    }
    setSubmitting(true);
    setError(null);
    setNotice(null);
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
      setNotice(`Saved ${formatPHP(created.totalAmount)}`);
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Save failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveDailySummary = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setNotice(null);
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
      setNotice('Summary saved');
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Save failed.');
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
      setNotice(`Paid ${formatPHP(amount)}`);
      setPaymentTarget(null);
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Payment failed.');
      setPaymentTarget(null);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold tracking-tight text-ink">Sari-Sari</h1>

        <div className="inline-flex rounded-lg border border-line bg-surface-subtle p-0.5">
          <button
            type="button"
            onClick={() => setMode('INDIVIDUAL')}
            className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors duration-150 ${
              mode === 'INDIVIDUAL'
                ? 'bg-white text-ink shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            Sale
          </button>
          <button
            type="button"
            onClick={() => setMode('DAILY_SUMMARY')}
            className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors duration-150 ${
              mode === 'DAILY_SUMMARY'
                ? 'bg-white text-ink shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            Daily Summary
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800">
          {error}
        </div>
      )}
      {notice && (
        <div role="status" className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800">
          <Check className="h-4 w-4 shrink-0" />
          {notice}
        </div>
      )}

      {mode === 'INDIVIDUAL' ? (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-8">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-ink-subtle" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search products"
                className="w-full rounded-lg border border-line bg-white py-2 pl-9 pr-3 text-sm text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedCategory('ALL')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors duration-150 ${
                  selectedCategory === 'ALL'
                    ? 'bg-ink text-white'
                    : 'border border-line bg-white text-ink-muted hover:text-ink'
                }`}
              >
                All ({products.length})
              </button>
              {saleCategories.map((cat) => {
                const count = products.filter((p) => p.category === cat).length;
                if (count === 0) return null;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors duration-150 ${
                      selectedCategory === cat
                        ? 'bg-sarisari-600 text-white'
                        : 'border border-line bg-white text-ink-muted hover:text-ink'
                    }`}
                  >
                    {cat} ({count})
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {visibleProducts.length === 0 ? (
                <p className="col-span-full rounded-xl border border-line bg-surface-subtle p-6 text-center text-xs text-ink-muted">
                  No products found
                </p>
              ) : (
                visibleProducts.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => addToCart(p)}
                    className="flex flex-col justify-between rounded-xl border border-line bg-white p-3 text-left transition-colors duration-150 hover:border-sarisari-600 active:scale-[0.98]"
                  >
                    <div>
                      <p className="truncate text-sm font-semibold text-ink">{p.name}</p>
                      <p className="mt-0.5 text-xs text-ink-muted tabular-nums">
                        {Number(p.currentStockBase)} {p.baseUnit.code}
                      </p>
                    </div>
                    <div className="mt-3 flex items-center justify-between">
                      <span className="text-sm font-bold text-sarisari-700 tabular-nums">
                        {formatPHP(p.sellingPrice)}
                      </span>
                      <Plus className="h-4 w-4 text-ink-subtle" />
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>

          <form
            onSubmit={handleSaveIndividualSale}
            className="flex flex-col justify-between rounded-xl border border-line bg-surface-subtle/60 p-4 lg:col-span-4"
          >
            <div>
              <div className="flex items-center justify-between pb-3">
                <h2 className="text-sm font-semibold text-ink">Cart</h2>
                {cart.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setCart([])}
                    className="text-xs text-ink-muted hover:text-rose-700"
                  >
                    Clear
                  </button>
                )}
              </div>

              {cart.length === 0 ? (
                <p className="border-t border-line py-8 text-center text-xs text-ink-muted">
                  Tap an item to add
                </p>
              ) : (
                <ul className="divide-y divide-line border-t border-line">
                  {cart.map((line) => (
                    <li
                      key={line.productId}
                      className="flex items-center justify-between gap-2 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-ink">{line.name}</p>
                        <p className="text-xs text-ink-muted tabular-nums">
                          {formatPHP(line.unitPrice)} / {line.unitCode}
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => updateQty(line.productId, -1)}
                          className="h-7 w-7 rounded-md border border-line-strong bg-white text-xs font-bold"
                        >
                          −
                        </button>
                        <span className="w-6 text-center text-xs font-semibold tabular-nums">
                          {line.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateQty(line.productId, 1)}
                          className="h-7 w-7 rounded-md border border-line-strong bg-white text-xs font-bold"
                        >
                          +
                        </button>
                        <button
                          type="button"
                          onClick={() => updateQty(line.productId, -line.quantity)}
                          className="ml-0.5 rounded-md p-1 text-ink-subtle hover:text-rose-600"
                          aria-label="Remove"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="mt-4 space-y-2.5 border-t border-line pt-4">
              <div className="flex items-baseline justify-between">
                <span className="text-xs font-medium text-ink-muted">Total</span>
                <span className="text-xl font-bold text-ink tabular-nums">
                  {formatPHP(cartTotal)}
                </span>
              </div>
              <input
                type="number"
                step="0.01"
                min="0"
                inputMode="decimal"
                value={amountReceived}
                onChange={(e) => setAmountReceived(e.target.value)}
                placeholder={`Cash received (${cartTotal.toFixed(2)})`}
                aria-label="Cash received"
                className="w-full rounded-lg border border-line-strong bg-white px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none"
              />
              <div className="space-y-1.5">
                <div className="flex flex-wrap gap-1.5">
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
                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors duration-150 ${
                        customerRef === tagVal
                          ? 'bg-sarisari-600 text-white'
                          : 'border border-line bg-white text-ink-muted hover:text-ink'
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
                  placeholder="Buyer note (optional)"
                  aria-label="Buyer note"
                  className="w-full rounded-lg border border-line-strong bg-white px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={cart.length === 0 || submitting}
                className="w-full rounded-lg bg-sarisari-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-sarisari-700 disabled:opacity-40"
              >
                {submitting ? 'Saving…' : 'Save Sale'}
              </button>
            </div>
          </form>
        </div>
      ) : (
        <form
          onSubmit={handleSaveDailySummary}
          className="max-w-lg space-y-4 rounded-xl border border-line bg-white p-5"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-ink-muted">Date</label>
              <input
                type="date"
                required
                value={summaryDate}
                onChange={(e) => setSummaryDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-line-strong px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-ink-muted">Mode</label>
              <select
                value={reconciliationMode}
                onChange={(e) =>
                  setReconciliationMode(
                    e.target.value as 'SUMMARY_ONLY_DAY' | 'ADDITIONAL_UNITEMIZED',
                  )
                }
                className="mt-1 w-full rounded-lg border border-line-strong px-3 py-2 text-sm"
              >
                <option value="SUMMARY_ONLY_DAY">Summary only</option>
                <option value="ADDITIONAL_UNITEMIZED">Additional unitemized</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-ink-muted">Sales (₱)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={summarySales}
                onChange={(e) => setSummarySales(e.target.value)}
                className="mt-1 w-full rounded-lg border border-line-strong px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-ink-muted">Collected (₱)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={summaryCollections}
                onChange={(e) => setSummaryCollections(e.target.value)}
                className="mt-1 w-full rounded-lg border border-line-strong px-3 py-2 text-sm"
              />
            </div>
          </div>
          <input
            type="text"
            value={summaryNotes}
            onChange={(e) => setSummaryNotes(e.target.value)}
            placeholder="Note (optional)"
            className="w-full rounded-lg border border-line-strong px-3 py-2 text-sm"
          />
          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-sarisari-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sarisari-700 disabled:opacity-50"
          >
            Save Summary
          </button>
        </form>
      )}

      {/* Recent Sales */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-ink">
          {mode === 'INDIVIDUAL' ? 'Recent Sales' : 'Recent Summaries'}
        </h2>
        {mode === 'INDIVIDUAL' ? (
          <div className="overflow-x-auto rounded-xl border border-line bg-white">
            <table className="min-w-full divide-y divide-line text-left text-sm">
              <thead className="bg-surface-subtle text-xs font-medium text-ink-muted">
                <tr>
                  <th className="px-3.5 py-2.5">Time</th>
                  <th className="px-3.5 py-2.5">Items</th>
                  <th className="px-3.5 py-2.5">Total</th>
                  <th className="px-3.5 py-2.5">Status</th>
                  <th className="px-3.5 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {recentSales.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-3.5 py-6 text-center text-xs text-ink-muted">
                      No sales yet
                    </td>
                  </tr>
                ) : (
                  recentSales.map((sale) => (
                    <tr key={sale.id}>
                      <td className="whitespace-nowrap px-3.5 py-2.5 text-xs text-ink-muted">
                        {formatManilaDateTime(sale.soldAt)}
                        {sale.customerReference && (
                          <p className="font-medium text-ink">{sale.customerReference}</p>
                        )}
                      </td>
                      <td className="px-3.5 py-2.5 text-xs text-ink">
                        {sale.items.map((it) => (
                          <div key={it.id}>
                            {Number(it.quantity)}× {it.itemNameSnapshot}
                          </div>
                        ))}
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-2.5 text-sm font-semibold text-ink tabular-nums">
                        {formatPHP(sale.totalAmount)}
                        {Number(sale.outstandingBalance) > 0 && (
                          <p className="text-[11px] font-medium text-amber-700">
                            Due {formatPHP(sale.outstandingBalance)}
                          </p>
                        )}
                      </td>
                      <td className="px-3.5 py-2.5 text-xs font-medium text-ink-muted">
                        {sale.paymentStatus}
                      </td>
                      <td className="px-3.5 py-2.5 text-right">
                        {sale.status === 'ACTIVE' && Number(sale.outstandingBalance) > 0 && (
                          <button
                            type="button"
                            onClick={() => setPaymentTarget(sale)}
                            className="rounded-md bg-emerald-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-800"
                          >
                            Pay
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-line bg-white">
            <table className="min-w-full divide-y divide-line text-left text-sm">
              <thead className="bg-surface-subtle text-xs font-medium text-ink-muted">
                <tr>
                  <th className="px-3.5 py-2.5">Date</th>
                  <th className="px-3.5 py-2.5">Sales</th>
                  <th className="px-3.5 py-2.5">Collected</th>
                  <th className="px-3.5 py-2.5">Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {summaries.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-3.5 py-6 text-center text-xs text-ink-muted">
                      No summaries yet
                    </td>
                  </tr>
                ) : (
                  summaries.map((s) => (
                    <tr key={s.id}>
                      <td className="px-3.5 py-2.5 text-xs font-medium text-ink">
                        {s.businessDate}
                      </td>
                      <td className="px-3.5 py-2.5 text-sm font-semibold tabular-nums">
                        {formatPHP(s.totalSalesAmount)}
                      </td>
                      <td className="px-3.5 py-2.5 text-sm font-semibold text-emerald-700 tabular-nums">
                        {formatPHP(s.totalCollectionsAmount)}
                      </td>
                      <td className="px-3.5 py-2.5 text-xs text-ink-muted">{s.notes ?? '—'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ActionModal
        open={Boolean(paymentTarget)}
        title="Add Payment"
        description={
          paymentTarget ? `Balance: ${formatPHP(paymentTarget.outstandingBalance)}` : undefined
        }
        confirmLabel="Save Payment"
        fields={
          paymentTarget
            ? [
                {
                  name: 'amount',
                  label: 'Amount (₱)',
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
