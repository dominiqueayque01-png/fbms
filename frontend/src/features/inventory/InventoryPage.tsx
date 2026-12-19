import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Boxes, PlusCircle } from 'lucide-react';
import { ActionModal } from '../../components/ActionModal';
import { ApiError, apiRequest } from '../../lib/api-client';
import { formatManilaDateTime } from '../../lib/format';
import {
  BusinessUnitCode,
  InventoryMovement,
  ProductWithStock,
  UnitOfMeasure,
} from '../../types/domain';

export function InventoryPage() {
  const [filterBu, setFilterBu] = useState<'ALL' | BusinessUnitCode>('ALL');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [stock, setStock] = useState<ProductWithStock[]>([]);
  const [movements, setMovements] = useState<InventoryMovement[]>([]);
  const [units, setUnits] = useState<UnitOfMeasure[]>([]);

  // Quick Add Karinderya Ingredient form
  const [ingName, setIngName] = useState('');
  const [ingUnit, setIngUnit] = useState('kg');
  const [ingReorder, setIngReorder] = useState('2');
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [adjustTarget, setAdjustTarget] = useState<ProductWithStock | null>(null);

  const loadData = useCallback(async () => {
    setError(null);
    try {
      const params = new URLSearchParams();
      if (filterBu !== 'ALL') params.set('businessUnit', filterBu);
      if (lowStockOnly) params.set('lowStockOnly', 'true');
      const qs = params.toString() ? `?${params.toString()}` : '';

      const [stockList, movementList, unitList] = await Promise.all([
        apiRequest<ProductWithStock[]>(`/inventory/stock${qs}`),
        apiRequest<InventoryMovement[]>(
          `/inventory/movements?limit=50${filterBu !== 'ALL' ? `&businessUnit=${filterBu}` : ''}`,
        ),
        apiRequest<UnitOfMeasure[]>('/products/units'),
      ]);
      setStock(stockList);
      setMovements(movementList);
      setUnits(unitList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load inventory.');
    }
  }, [filterBu, lowStockOnly]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleAddIngredient = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    try {
      await apiRequest('/products', {
        method: 'POST',
        body: {
          businessUnitCode: 'KARINDERYA',
          itemKind: 'INGREDIENT',
          name: ingName.trim(),
          baseUnitCode: ingUnit,
          purchaseUnitCode: ingUnit,
          conversionFactor: 1,
          purchaseCost: 0,
          sellingPrice: 0,
          reorderLevel: Number(ingReorder),
        },
      });
      setIngName('');
      setSuccessMsg('Karinderya ingredient added to inventory catalog.');
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to add ingredient.');
    }
  };

  const handleConfirmAdjust = async (values: Record<string, string>) => {
    if (!adjustTarget) return;
    const quantityDeltaBase = Number(values.quantityDeltaBase);
    const reason = (values.reason || '').trim();
    if (!Number.isFinite(quantityDeltaBase) || quantityDeltaBase === 0 || reason.length < 3) return;

    setError(null);
    try {
      await apiRequest('/inventory/adjustments', {
        method: 'POST',
        body: {
          inventoryItemId: adjustTarget.id,
          movementType: 'ADJUSTMENT',
          quantityDeltaBase,
          reason,
        },
      });
      setSuccessMsg('Inventory adjustment recorded in movement ledger.');
      setAdjustTarget(null);
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to record adjustment.');
      setAdjustTarget(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-white">
            <Boxes className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-slate-900">Inventory &amp; Movement Ledger</h2>
            <p className="text-sm text-slate-600">
              Current stock is calculated from the movement ledger (Stock In − Stock Out).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={filterBu}
            onChange={(e) => setFilterBu(e.target.value as 'ALL' | BusinessUnitCode)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="ALL">All Units</option>
            <option value="KARINDERYA">Karinderya Ingredients</option>
            <option value="SARI_SARI_STORE">Sari-Sari Merchandise</option>
          </select>
          <label className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm">
            <input
              type="checkbox"
              checked={lowStockOnly}
              onChange={(e) => setLowStockOnly(e.target.checked)}
            />
            Low Stock Only
          </label>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}
      {successMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {successMsg}
        </div>
      )}

      {/* Quick Add Karinderya Ingredient */}
      <form
        onSubmit={handleAddIngredient}
        className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-4"
      >
        <input
          type="text"
          required
          value={ingName}
          onChange={(e) => setIngName(e.target.value)}
          placeholder="Add Karinderya ingredient (e.g., Pork Belly)"
          className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm sm:col-span-2"
        />
        <div className="flex gap-2">
          <select
            value={ingUnit}
            onChange={(e) => setIngUnit(e.target.value)}
            className="flex-1 rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
          >
            {units.map((u) => (
              <option key={u.id} value={u.code}>
                {u.name} ({u.code})
              </option>
            ))}
          </select>
          <input
            type="number"
            min="0"
            value={ingReorder}
            onChange={(e) => setIngReorder(e.target.value)}
            placeholder="Reorder"
            className="w-24 rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
          />
        </div>
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-karinderya-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-karinderya-700"
        >
          <PlusCircle className="h-4 w-4" />
          Add Ingredient
        </button>
      </form>

      {/* Current Stock Table */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
          <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Item</th>
              <th className="px-4 py-3">Kind</th>
              <th className="px-4 py-3">Current Stock</th>
              <th className="px-4 py-3">Reorder Level</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {stock.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                  No inventory items match the current filter.
                </td>
              </tr>
            ) : (
              stock.map((item) => (
                <tr key={item.id}>
                  <td className="px-4 py-3 font-medium text-slate-900">{item.name}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">{item.itemKind}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        item.isLowStock
                          ? 'bg-amber-50 text-amber-800'
                          : 'bg-emerald-50 text-emerald-700'
                      }`}
                    >
                      {item.isLowStock && <AlertTriangle className="h-3.5 w-3.5" />}
                      {Number(item.currentStockBase)} {item.baseUnit.code}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {Number(item.reorderLevel)} {item.baseUnit.code}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => setAdjustTarget(item)}
                      className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Adjust Stock
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Movement Ledger */}
      <section className="space-y-3">
        <h3 className="text-base font-semibold text-slate-900">Recent Inventory Movements</h3>
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Time (PHT)</th>
                <th className="px-4 py-3">Item</th>
                <th className="px-4 py-3">Movement</th>
                <th className="px-4 py-3">Delta</th>
                <th className="px-4 py-3">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {movements.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                    No inventory movements recorded yet.
                  </td>
                </tr>
              ) : (
                movements.map((m) => {
                  const delta = Number(m.quantityDeltaBase);
                  return (
                    <tr key={m.id}>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-600">
                        {formatManilaDateTime(m.occurredAt)}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900">
                        {m.inventoryItem.name}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">
                        {m.movementType}
                      </td>
                      <td
                        className={`whitespace-nowrap px-4 py-3 font-semibold ${
                          delta >= 0 ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {delta > 0 ? `+${delta}` : delta} {m.inventoryItem.baseUnit.code}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">{m.notes || '—'}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      <ActionModal
        open={Boolean(adjustTarget)}
        title={adjustTarget ? `Adjust Stock — ${adjustTarget.name}` : ''}
        description={
          adjustTarget
            ? `Current stock: ${Number(adjustTarget.currentStockBase)} ${adjustTarget.baseUnit.code}(s). Use a negative number (e.g. -2) to deduct or positive (+5) to add.`
            : undefined
        }
        confirmLabel="Save Adjustment"
        fields={
          adjustTarget
            ? [
                {
                  name: 'quantityDeltaBase',
                  label: `Stock Change (${adjustTarget.baseUnit.code}s)`,
                  type: 'number',
                  step: '0.0001',
                  placeholder: 'e.g., -2 or 5',
                  required: true,
                },
                {
                  name: 'reason',
                  label: 'Reason (minimum 3 characters)',
                  type: 'text',
                  placeholder: 'e.g., Physical stock count correction',
                  required: true,
                },
              ]
            : []
        }
        onCancel={() => setAdjustTarget(null)}
        onConfirm={handleConfirmAdjust}
      />
    </div>
  );
}
