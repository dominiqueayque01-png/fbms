import React, { useCallback, useEffect, useState } from 'react';
import { ShoppingBag, CheckCircle2 } from 'lucide-react';
import { ActionModal } from '../../components/ActionModal';
import { ApiError, apiRequest } from '../../lib/api-client';
import { formatPHP } from '../../lib/format';
import { BusinessUnitCode, ProductWithStock, Purchase } from '../../types/domain';

export function PurchasesPage() {
  const [items, setItems] = useState<ProductWithStock[]>([]);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [scope, setScope] = useState<'KARINDERYA' | 'SARI_SARI_STORE' | 'SHARED'>('KARINDERYA');
  const [supplierName, setSupplierName] = useState('');
  const [selectedItemId, setSelectedItemId] = useState('');
  const [purchaseQty, setPurchaseQty] = useState('1');
  const [unitCost, setUnitCost] = useState('');
  const [amountPaid, setAmountPaid] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [voidTarget, setVoidTarget] = useState<Purchase | null>(null);

  const loadData = useCallback(async () => {
    setError(null);
    try {
      const [stockList, purchaseList] = await Promise.all([
        apiRequest<ProductWithStock[]>('/inventory/stock'),
        apiRequest<Purchase[]>('/purchases'),
      ]);
      setItems(stockList);
      setPurchases(purchaseList);
      if (stockList.length > 0 && !selectedItemId) {
        setSelectedItemId(stockList[0].id);
        setUnitCost(stockList[0].purchaseCost);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load purchases.');
    }
  }, [selectedItemId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const selectedItem = items.find((i) => i.id === selectedItemId);
  const previewBaseAdded = selectedItem
    ? Number(purchaseQty || 0) * Number(selectedItem.conversionFactor)
    : 0;
  const previewTotal = Number(purchaseQty || 0) * Number(unitCost || 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItemId) return;
    setSubmitting(true);
    setError(null);
    setSuccessMsg(null);
    try {
      await apiRequest('/purchases', {
        method: 'POST',
        body: {
          allocationScope: scope === 'SHARED' ? 'SHARED' : 'BUSINESS_UNIT',
          businessUnitCode: scope === 'SHARED' ? undefined : (scope as BusinessUnitCode),
          supplierName: supplierName.trim() || undefined,
          items: [
            {
              inventoryItemId: selectedItemId,
              purchaseQuantity: Number(purchaseQty),
              unitCost: Number(unitCost),
            },
          ],
          amountPaid: amountPaid.trim() === '' ? previewTotal : Number(amountPaid),
          notes: notes.trim() || undefined,
        },
      });
      setNotes('');
      setAmountPaid('');
      setSuccessMsg('Purchase recorded and stock added once to the inventory ledger.');
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to record purchase.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmVoid = async (values: Record<string, string>) => {
    if (!voidTarget) return;
    const reason = (values.reason || '').trim();
    if (reason.length < 3) return;
    setError(null);
    try {
      await apiRequest(`/purchases/${voidTarget.id}/void`, {
        method: 'POST',
        body: { reason },
      });
      setSuccessMsg('Purchase voided and stock receipt reversed.');
      setVoidTarget(null);
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to void purchase.');
      setVoidTarget(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-white">
          <ShoppingBag className="h-5 w-5" />
        </div>
        <div>
          <h2 className="text-xl font-bold text-slate-900">Purchases</h2>
          <p className="text-sm text-slate-600">
            Record Balintawak groceries and Sari-Sari restocks once; subsequent use is tracked as
            inventory consumption.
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
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <select
            value={scope}
            onChange={(e) =>
              setScope(e.target.value as 'KARINDERYA' | 'SARI_SARI_STORE' | 'SHARED')
            }
            className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
          >
            <option value="KARINDERYA">Karinderya</option>
            <option value="SARI_SARI_STORE">Sari-Sari Store</option>
            <option value="SHARED">Shared Purchase</option>
          </select>

          <input
            type="text"
            value={supplierName}
            onChange={(e) => setSupplierName(e.target.value)}
            placeholder="Supplier / Market (e.g., Balintawak)"
            className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
          />

          <select
            value={selectedItemId}
            onChange={(e) => {
              setSelectedItemId(e.target.value);
              const found = items.find((i) => i.id === e.target.value);
              if (found) setUnitCost(found.purchaseCost);
            }}
            className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
          >
            {items.length === 0 ? (
              <option value="">Add items in Inventory/Products first</option>
            ) : (
              items.map((it) => (
                <option key={it.id} value={it.id}>
                  {it.name} ({it.purchaseUnit.code} → {Number(it.conversionFactor)}{' '}
                  {it.baseUnit.code})
                </option>
              ))
            )}
          </select>

          <input
            type="number"
            step="0.0001"
            min="0.0001"
            required
            value={purchaseQty}
            onChange={(e) => setPurchaseQty(e.target.value)}
            placeholder="Qty in purchase units"
            className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
          />

          <input
            type="number"
            step="0.01"
            min="0"
            required
            value={unitCost}
            onChange={(e) => setUnitCost(e.target.value)}
            placeholder="Unit cost (₱)"
            className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
          />

          <input
            type="number"
            step="0.01"
            min="0"
            value={amountPaid}
            onChange={(e) => setAmountPaid(e.target.value)}
            placeholder={`Amount paid (default ${previewTotal.toFixed(2)})`}
            className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
          />

          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Notes (e.g., good for 2 days)"
            className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm sm:col-span-2"
          />
        </div>

        <div className="flex flex-col gap-3 border-t border-slate-100 pt-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-slate-600">
            {selectedItem
              ? `Adds ${previewBaseAdded} ${selectedItem.baseUnit.code}(s) · Total: ${formatPHP(previewTotal)}`
              : 'Select an item to preview stock addition.'}
          </p>
          <button
            type="submit"
            disabled={!selectedItemId || submitting}
            className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {submitting ? 'Saving…' : 'Record Purchase'}
          </button>
        </div>
      </form>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
          <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3">Unit / Supplier</th>
              <th className="px-4 py-3">Items Added</th>
              <th className="px-4 py-3">Total / Paid</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {purchases.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                  No purchases recorded yet.
                </td>
              </tr>
            ) : (
              purchases.map((p) => (
                <tr key={p.id} className={p.status === 'VOIDED' ? 'bg-slate-50 opacity-60' : ''}>
                  <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-600">
                    {p.purchaseDate}
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-900">
                      {p.businessUnit ? p.businessUnit.name : 'Shared'}
                    </p>
                    {p.supplierName && <p className="text-xs text-slate-500">{p.supplierName}</p>}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-700">
                    {p.items.map((it) => (
                      <div key={it.id}>
                        {it.inventoryItem.name}: +{Number(it.baseQuantityAdded)} base units
                      </div>
                    ))}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-xs">
                    <p className="font-semibold text-slate-900">{formatPHP(p.totalAmount)}</p>
                    <p className="text-emerald-700">Paid: {formatPHP(p.amountPaid)}</p>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {p.status === 'ACTIVE' ? (
                      <button
                        type="button"
                        onClick={() => setVoidTarget(p)}
                        className="rounded-lg border border-rose-300 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
                      >
                        Void
                      </button>
                    ) : (
                      <span className="text-xs font-semibold text-slate-500">VOIDED</span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <ActionModal
        open={Boolean(voidTarget)}
        title="Void Purchase"
        description={
          voidTarget
            ? `Void purchase of ${formatPHP(voidTarget.totalAmount)}? This will reverse the added stock.`
            : undefined
        }
        confirmLabel="Void Purchase"
        danger
        fields={[
          {
            name: 'reason',
            label: 'Reason for voiding (minimum 3 characters)',
            type: 'text',
            placeholder: 'e.g., Duplicate entry',
            required: true,
          },
        ]}
        onCancel={() => setVoidTarget(null)}
        onConfirm={handleConfirmVoid}
      />
    </div>
  );
}
