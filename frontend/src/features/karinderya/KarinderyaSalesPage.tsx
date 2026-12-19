import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Trash2, CheckCircle2, UtensilsCrossed } from 'lucide-react';
import { ActionModal } from '../../components/ActionModal';
import { ApiError, apiRequest } from '../../lib/api-client';
import { formatManilaDateTime, formatPHP } from '../../lib/format';
import { generateIdempotencyKey } from '../../lib/idempotency';
import { MenuItem, OperatingPeriod, Sale } from '../../types/domain';
import { useAuth } from '../auth/AuthContext';

interface CartLine {
  servingId: string;
  itemName: string;
  servingName: string;
  unitPrice: number;
  quantity: number;
}

export function KarinderyaSalesPage() {
  const { reconnectVersion, liveSyncVersion, connectionStatus } = useAuth();
  const [periods, setPeriods] = useState<OperatingPeriod[]>([]);
  const [selectedPeriodCode, setSelectedPeriodCode] = useState<'BREAKFAST' | 'LUNCH'>('BREAKFAST');
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [recentSales, setRecentSales] = useState<Sale[]>([]);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [amountReceived, setAmountReceived] = useState<string>('');
  const [customerRef, setCustomerRef] = useState('');
  const [pendingIdempotencyKey, setPendingIdempotencyKey] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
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
      setError(err instanceof Error ? err.message : 'Failed to load Karinderya sales data.');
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

  const addToCart = (item: MenuItem, servingId: string, servingName: string, price: string) => {
    const unitPrice = Number(price);
    setCart((prev) => {
      const existing = prev.find((l) => l.servingId === servingId);
      if (existing) {
        return prev.map((l) =>
          l.servingId === servingId ? { ...l, quantity: l.quantity + 1 } : l,
        );
      }
      return [...prev, { servingId, itemName: item.name, servingName, unitPrice, quantity: 1 }];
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
      setError('Device is currently offline. Transaction was NOT saved — reconnect and try again.');
      return;
    }
    setSubmitting(true);
    setError(null);
    setSuccessMsg(null);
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
      setSuccessMsg(
        `Sale saved (${formatPHP(created.totalAmount)} · ${created.paymentStatus}${
          created.changeGiven && Number(created.changeGiven) > 0
            ? ` · Change: ${formatPHP(created.changeGiven)}`
            : ''
        }).`,
      );
      await loadData();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? `NOT SAVED: ${err.message} (Safe to retry — duplicate protection active.)`
          : 'NOT SAVED: Failed to reach server. Safe to retry once reconnected.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmPayment = async (values: Record<string, string>) => {
    if (!paymentTarget) return;
    const amount = Number(values.amount);
    if (!Number.isFinite(amount) || amount <= 0) return;

    setError(null);
    setSuccessMsg(null);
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
      setSuccessMsg('Sale voided and logged in audit trail.');
      setVoidTarget(null);
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to void sale.');
      setVoidTarget(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-karinderya-100 text-karinderya-700">
            <UtensilsCrossed className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-slate-900">Karinderya Sales</h2>
            <p className="text-sm text-slate-600">
              Showing Today&apos;s Menu only ·{' '}
              <Link to="/karinderya/menu" className="font-semibold text-karinderya-700 underline">
                Set Today&apos;s Dishes
              </Link>
            </p>
          </div>
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
          {(['BREAKFAST', 'LUNCH'] as const).map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => setSelectedPeriodCode(code)}
              className={`rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
                selectedPeriodCode === code
                  ? 'bg-karinderya-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {code === 'BREAKFAST' ? 'Breakfast / Almusal' : 'Lunch / Tanghalian'}
            </button>
          ))}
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

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Menu Picker */}
        <div className="space-y-3 lg:col-span-2">
          {loading && menuItems.length === 0 ? (
            <div className="h-48 animate-pulse rounded-2xl bg-slate-200" />
          ) : menuItems.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-600">
              No dishes are currently turned ON for{' '}
              <strong>
                {selectedPeriodCode === 'BREAKFAST' ? 'Breakfast / Almusal' : 'Lunch / Tanghalian'}
              </strong>{' '}
              on Today&apos;s Menu.{' '}
              <Link to="/karinderya/menu" className="font-semibold text-karinderya-700 underline">
                Go to Karinderya Menu
              </Link>{' '}
              to enable today&apos;s dishes.
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {menuItems.map((item) => (
                <div
                  key={item.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
                >
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                    {item.category?.name}
                  </p>
                  <h3 className="text-base font-semibold text-slate-900">{item.name}</h3>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {item.servings
                      .filter((s) => s.isActive)
                      .map((serving) => (
                        <button
                          key={serving.id}
                          type="button"
                          onClick={() =>
                            addToCart(item, serving.id, serving.servingName, serving.currentPrice)
                          }
                          className="inline-flex items-center gap-1.5 rounded-xl border border-karinderya-600/30 bg-karinderya-50 px-3 py-2 text-sm font-semibold text-karinderya-700 hover:bg-karinderya-100 active:scale-[0.98]"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>{serving.servingName}</span>
                          <span className="font-bold">{formatPHP(serving.currentPrice)}</span>
                        </button>
                      ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Order Cart */}
        <form
          onSubmit={handleSaveSale}
          className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <div>
            <h3 className="text-base font-semibold text-slate-900">Current Order</h3>
            {cart.length === 0 ? (
              <p className="mt-4 rounded-xl bg-slate-50 p-4 text-center text-sm text-slate-500">
                Tap a dish serving on the left to start an order.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-slate-100">
                {cart.map((line) => (
                  <li
                    key={line.servingId}
                    className="flex items-center justify-between gap-2 py-2.5"
                  >
                    <div>
                      <p className="text-sm font-medium text-slate-900">{line.itemName}</p>
                      <p className="text-xs text-slate-500">
                        {line.servingName} · {formatPHP(line.unitPrice)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => updateQty(line.servingId, -1)}
                        className="h-8 w-8 rounded-lg border border-slate-300 text-sm font-bold hover:bg-slate-100"
                      >
                        −
                      </button>
                      <span className="w-7 text-center text-sm font-semibold">{line.quantity}</span>
                      <button
                        type="button"
                        onClick={() => updateQty(line.servingId, 1)}
                        className="h-8 w-8 rounded-lg border border-slate-300 text-sm font-bold hover:bg-slate-100"
                      >
                        +
                      </button>
                      <button
                        type="button"
                        onClick={() => updateQty(line.servingId, -line.quantity)}
                        className="ml-1 rounded-lg p-1.5 text-slate-400 hover:text-rose-600"
                        aria-label="Remove item"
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
              <span>Order Total</span>
              <span>{formatPHP(cartTotal)}</span>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600">
                Amount Received (leave blank for exact {formatPHP(cartTotal)})
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={amountReceived}
                onChange={(e) => setAmountReceived(e.target.value)}
                placeholder={cartTotal.toFixed(2)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600">
                Customer Name / Reference (optional, helpful for partial payments)
              </label>
              <input
                type="text"
                value={customerRef}
                onChange={(e) => setCustomerRef(e.target.value)}
                placeholder="Optional"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={cart.length === 0 || submitting}
              className="w-full rounded-xl bg-karinderya-600 px-4 py-3 text-base font-semibold text-white hover:bg-karinderya-700 disabled:opacity-50"
            >
              {submitting ? 'Saving Sale…' : 'Save Karinderya Sale'}
            </button>
          </div>
        </form>
      </div>

      {/* Recent Karinderya Sales */}
      <section className="space-y-3">
        <h3 className="text-base font-semibold text-slate-900">Recent Karinderya Sales</h3>
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Time (PHT)</th>
                <th className="px-4 py-3">Items</th>
                <th className="px-4 py-3">Total</th>
                <th className="px-4 py-3">Paid / Balance</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {recentSales.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                    No Karinderya sales recorded yet.
                  </td>
                </tr>
              ) : (
                recentSales.map((sale) => (
                  <tr
                    key={sale.id}
                    className={sale.status === 'VOIDED' ? 'bg-slate-50 opacity-60' : ''}
                  >
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-600">
                      {formatManilaDateTime(sale.soldAt)}
                      {sale.customerReference && (
                        <p className="font-medium text-slate-800">{sale.customerReference}</p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">
                      {sale.items.map((it) => (
                        <div key={it.id}>
                          {Number(it.quantity)}× {it.itemNameSnapshot} ({it.servingNameSnapshot}) @{' '}
                          {formatPHP(it.unitPriceSnapshot)}
                        </div>
                      ))}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-semibold text-slate-900">
                      {formatPHP(sale.totalAmount)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs">
                      <p className="text-emerald-700">Paid: {formatPHP(sale.totalPaid)}</p>
                      {Number(sale.outstandingBalance) > 0 && (
                        <p className="font-semibold text-amber-700">
                          Bal: {formatPHP(sale.outstandingBalance)}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                        {sale.status === 'VOIDED' ? 'VOIDED' : sale.paymentStatus}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <div className="inline-flex gap-2">
                        {sale.status === 'ACTIVE' && Number(sale.outstandingBalance) > 0 && (
                          <button
                            type="button"
                            onClick={() => setPaymentTarget(sale)}
                            className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                          >
                            + Payment
                          </button>
                        )}
                        {sale.status === 'ACTIVE' && (
                          <button
                            type="button"
                            onClick={() => setVoidTarget(sale)}
                            className="rounded-lg border border-rose-300 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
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
        title="Record Additional Payment"
        description={
          paymentTarget
            ? `Sale total: ${formatPHP(paymentTarget.totalAmount)} · Remaining balance: ${formatPHP(
                paymentTarget.outstandingBalance,
              )}`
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

      <ActionModal
        open={Boolean(voidTarget)}
        title="Void Karinderya Sale"
        description={
          voidTarget
            ? `Void sale of ${formatPHP(voidTarget.totalAmount)}? This will reverse payments and remain auditable.`
            : undefined
        }
        confirmLabel="Void Sale"
        danger
        fields={[
          {
            name: 'reason',
            label: 'Reason for voiding (minimum 3 characters)',
            type: 'text',
            placeholder: 'e.g., Wrong serving entered',
            required: true,
          },
        ]}
        onCancel={() => setVoidTarget(null)}
        onConfirm={handleConfirmVoid}
      />
    </div>
  );
}
