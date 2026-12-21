import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Plus, Trash2 } from 'lucide-react';
import { ActionModal } from '../../components/ActionModal';
import { ApiError, apiRequest } from '../../lib/api-client';
import { getDishImageUrl } from '../../lib/dish-images';
import { formatManilaDateTime, formatPHP } from '../../lib/format';
import { generateIdempotencyKey } from '../../lib/idempotency';
import { MenuItem, OperatingPeriod, Sale } from '../../types/domain';
import { useAuth } from '../auth/AuthContext';

interface CartLine {
  servingId: string;
  itemId: string;
  itemName: string;
  servingName: string;
  unitPrice: number;
  quantity: number;
}

export function KarinderyaSalesPage() {
  const { reconnectVersion, liveSyncVersion, connectionStatus } = useAuth();
  const [periods, setPeriods] = useState<OperatingPeriod[]>([]);
  const [selectedPeriodCode, setSelectedPeriodCode] = useState<'BREAKFAST' | 'LUNCH'>('LUNCH');
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [recentSales, setRecentSales] = useState<Sale[]>([]);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [amountReceived, setAmountReceived] = useState('');
  const [customerRef, setCustomerRef] = useState('');
  const [pendingIdempotencyKey, setPendingIdempotencyKey] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [paymentTarget, setPaymentTarget] = useState<Sale | null>(null);
  const [voidTarget, setVoidTarget] = useState<Sale | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [periodList, items, sales] = await Promise.all([
        apiRequest<OperatingPeriod[]>('/business-units/KARINDERYA/operating-periods'),
        apiRequest<MenuItem[]>(`/menu/items?todayOnly=true&period=${selectedPeriodCode}`),
        apiRequest<Sale[]>('/sales?businessUnit=KARINDERYA'),
      ]);
      setPeriods(periodList);
      setMenuItems(items);
      setRecentSales(sales);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load sales.');
    } finally {
      setLoading(false);
    }
  }, [selectedPeriodCode]);

  useEffect(() => {
    void loadData();
  }, [loadData, reconnectVersion, liveSyncVersion]);

  const cartTotal = useMemo(
    () => cart.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0),
    [cart],
  );

  const itemCountInCart = useMemo(() => {
    const map = new Map<string, number>();
    for (const line of cart) {
      map.set(line.itemId, (map.get(line.itemId) ?? 0) + line.quantity);
    }
    return map;
  }, [cart]);

  const addToCart = (item: MenuItem, servingId: string, servingName: string, price: string) => {
    const unitPrice = Number(price);
    setNotice(null);
    setCart((prev) => {
      const existing = prev.find((l) => l.servingId === servingId);
      if (existing) {
        return prev.map((l) =>
          l.servingId === servingId ? { ...l, quantity: l.quantity + 1 } : l,
        );
      }
      return [
        ...prev,
        { servingId, itemId: item.id, itemName: item.name, servingName, unitPrice, quantity: 1 },
      ];
    });
  };

  const updateQty = (servingId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((l) => (l.servingId === servingId ? { ...l, quantity: l.quantity + delta } : l))
        .filter((l) => l.quantity > 0),
    );
  };

  const handleSaveSale = async (e: React.FormEvent) => {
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
      const activePeriod = periods.find((p) => p.code === selectedPeriodCode);
      const received = amountReceived.trim() === '' ? cartTotal : Number(amountReceived);
      const created = await apiRequest<Sale>('/sales/karinderya', {
        method: 'POST',
        idempotencyKey,
        body: {
          operatingPeriodId: activePeriod?.id,
          items: cart.map((l) => ({ menuItemServingId: l.servingId, quantity: l.quantity })),
          amountReceived: received,
          customerReference: customerRef.trim() || undefined,
        },
      });
      setCart([]);
      setAmountReceived('');
      setCustomerRef('');
      setPendingIdempotencyKey(null);
      const changeText =
        created.changeGiven && Number(created.changeGiven) > 0
          ? ` Change ${formatPHP(created.changeGiven)}`
          : '';
      setNotice(`Saved ${formatPHP(created.totalAmount)}.${changeText}`);
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Save failed. Retry when online.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmPayment = async (values: Record<string, string>) => {
    if (!paymentTarget) return;
    const amount = Number(values.amount);
    if (!Number.isFinite(amount) || amount <= 0) return;

    setError(null);
    setNotice(null);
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

  const handleConfirmVoid = async (values: Record<string, string>) => {
    if (!voidTarget) return;
    const reason = (values.reason || '').trim();
    if (reason.length < 3) return;
    setError(null);
    try {
      await apiRequest(`/sales/${voidTarget.id}/void`, {
        method: 'POST',
        body: { reason },
      });
      setNotice('Sale voided');
      setVoidTarget(null);
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Void failed.');
      setVoidTarget(null);
    }
  };

  const shortServingLabel = (servingName: string) => {
    const lower = servingName.toLowerCase();
    if (lower.includes('half')) return 'Half';
    if (lower.includes('regular') || lower.includes('one order')) return 'Order';
    return servingName;
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="text-xl font-bold tracking-tight text-ink">Karinderya</h1>
          <Link
            to="/karinderya/menu"
            className="text-xs font-medium text-karinderya-600 underline hover:text-karinderya-700"
          >
            Edit menu
          </Link>
        </div>

        <div className="inline-flex rounded-lg border border-line bg-surface-subtle p-0.5">
          {(['BREAKFAST', 'LUNCH'] as const).map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => setSelectedPeriodCode(code)}
              className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors duration-150 ${
                selectedPeriodCode === code
                  ? 'bg-white text-ink shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              {code === 'BREAKFAST' ? 'Breakfast' : 'Lunch'}
            </button>
          ))}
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

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Photo Dish Grid */}
        <div className="lg:col-span-8">
          {loading && menuItems.length === 0 ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div key={n} className="h-48 animate-pulse rounded-xl bg-surface-subtle" />
              ))}
            </div>
          ) : menuItems.length === 0 ? (
            <div className="rounded-xl border border-line bg-surface-subtle p-8 text-center">
              <p className="text-sm text-ink-muted">No dishes on today&apos;s menu.</p>
              <Link
                to="/karinderya/menu"
                className="mt-3 inline-block rounded-lg bg-ink px-4 py-2 text-xs font-semibold text-white hover:bg-ink/90"
              >
                Select today&apos;s dishes
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {menuItems.map((item) => {
                const activeServings = item.servings.filter((s) => s.isActive);
                const qtyInCart = itemCountInCart.get(item.id) ?? 0;
                const photoSrc = getDishImageUrl(item);

                return (
                  <div
                    key={item.id}
                    className={`overflow-hidden rounded-xl border bg-white transition-colors duration-150 ${
                      qtyInCart > 0 ? 'border-karinderya-600' : 'border-line'
                    }`}
                  >
                    <div className="relative aspect-[4/3] w-full overflow-hidden bg-surface-subtle">
                      <img
                        src={photoSrc}
                        alt={item.name}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                      {qtyInCart > 0 && (
                        <span className="absolute right-2 top-2 rounded-full bg-karinderya-600 px-2 py-0.5 text-xs font-bold text-white tabular-nums">
                          ×{qtyInCart}
                        </span>
                      )}
                    </div>

                    <div className="p-2.5">
                      <h3 className="truncate text-sm font-semibold text-ink">{item.name}</h3>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {activeServings.map((serving) => (
                          <button
                            key={serving.id}
                            type="button"
                            onClick={() =>
                              addToCart(item, serving.id, serving.servingName, serving.currentPrice)
                            }
                            className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-line bg-surface-subtle px-2 py-1.5 text-xs font-semibold text-ink transition-colors duration-150 hover:border-karinderya-600 hover:bg-karinderya-50 hover:text-karinderya-700 active:scale-[0.98]"
                          >
                            <Plus className="h-3 w-3 shrink-0" />
                            {activeServings.length > 1 && (
                              <span className="truncate text-[11px] font-medium text-ink-muted">
                                {shortServingLabel(serving.servingName)}
                              </span>
                            )}
                            <span className="tabular-nums">{formatPHP(serving.currentPrice)}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Order Cart */}
        <form
          onSubmit={handleSaveSale}
          className="flex flex-col justify-between rounded-xl border border-line bg-surface-subtle/60 p-4 lg:col-span-4"
        >
          <div>
            <div className="flex items-center justify-between pb-3">
              <h2 className="text-sm font-semibold text-ink">Order</h2>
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
                Tap a dish to add
              </p>
            ) : (
              <ul className="divide-y divide-line border-t border-line">
                {cart.map((line) => (
                  <li
                    key={line.servingId}
                    className="flex items-center justify-between gap-2 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-ink">{line.itemName}</p>
                      <p className="text-xs text-ink-muted tabular-nums">
                        {shortServingLabel(line.servingName)} {formatPHP(line.unitPrice)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => updateQty(line.servingId, -1)}
                        className="h-7 w-7 rounded-md border border-line-strong bg-white text-xs font-bold text-ink hover:bg-surface-muted"
                        aria-label="Decrease"
                      >
                        −
                      </button>
                      <span className="w-6 text-center text-xs font-semibold tabular-nums">
                        {line.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateQty(line.servingId, 1)}
                        className="h-7 w-7 rounded-md border border-line-strong bg-white text-xs font-bold text-ink hover:bg-surface-muted"
                        aria-label="Increase"
                      >
                        +
                      </button>
                      <button
                        type="button"
                        onClick={() => updateQty(line.servingId, -line.quantity)}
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

            <input
              type="text"
              value={customerRef}
              onChange={(e) => setCustomerRef(e.target.value)}
              placeholder="Customer name (optional)"
              aria-label="Customer name"
              className="w-full rounded-lg border border-line-strong bg-white px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none"
            />

            <button
              type="submit"
              disabled={cart.length === 0 || submitting}
              className="w-full rounded-lg bg-karinderya-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-karinderya-700 disabled:opacity-40"
            >
              {submitting ? 'Saving…' : 'Save Sale'}
            </button>
          </div>
        </form>
      </div>

      {/* Recent Sales */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-ink">Recent Sales</h2>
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
                  <tr
                    key={sale.id}
                    className={sale.status === 'VOIDED' ? 'bg-surface-subtle opacity-50' : ''}
                  >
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
                      {sale.status === 'VOIDED' ? 'Voided' : sale.paymentStatus}
                    </td>
                    <td className="whitespace-nowrap px-3.5 py-2.5 text-right">
                      <div className="inline-flex gap-1.5">
                        {sale.status === 'ACTIVE' && Number(sale.outstandingBalance) > 0 && (
                          <button
                            type="button"
                            onClick={() => setPaymentTarget(sale)}
                            className="rounded-md bg-emerald-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-800"
                          >
                            Pay
                          </button>
                        )}
                        {sale.status === 'ACTIVE' && (
                          <button
                            type="button"
                            onClick={() => setVoidTarget(sale)}
                            className="rounded-md border border-line-strong px-2.5 py-1 text-xs font-medium text-ink-muted hover:border-rose-300 hover:text-rose-700"
                          >
                            Void
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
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

      <ActionModal
        open={Boolean(voidTarget)}
        title="Void Sale"
        description={voidTarget ? `Void ${formatPHP(voidTarget.totalAmount)}?` : undefined}
        confirmLabel="Void"
        danger
        fields={[
          {
            name: 'reason',
            label: 'Reason',
            type: 'text',
            placeholder: 'Wrong item',
            required: true,
          },
        ]}
        onCancel={() => setVoidTarget(null)}
        onConfirm={handleConfirmVoid}
      />
    </div>
  );
}
