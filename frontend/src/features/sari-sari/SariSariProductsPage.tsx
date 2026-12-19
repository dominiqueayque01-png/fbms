import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { PackagePlus, AlertTriangle } from 'lucide-react';
import { ActionModal } from '../../components/ActionModal';
import { SARI_SARI_CATEGORIES } from '../../constants/sari-sari-categories';
import { ApiError, apiRequest } from '../../lib/api-client';
import { formatPHP } from '../../lib/format';
import { ProductWithStock, UnitOfMeasure } from '../../types/domain';

export function SariSariProductsPage() {
  const [units, setUnits] = useState<UnitOfMeasure[]>([]);
  const [products, setProducts] = useState<ProductWithStock[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [restockTarget, setRestockTarget] = useState<ProductWithStock | null>(null);

  const [name, setName] = useState('');
  const [category, setCategory] = useState(SARI_SARI_CATEGORIES[0].value);
  const [customCategory, setCustomCategory] = useState('');
  const [filterCategory, setFilterCategory] = useState('ALL');
  const [purchaseUnitCode, setPurchaseUnitCode] = useState('box');
  const [baseUnitCode, setBaseUnitCode] = useState('sachet');
  const [conversionFactor, setConversionFactor] = useState('24');
  const [purchaseCost, setPurchaseCost] = useState('120');
  const [sellingPrice, setSellingPrice] = useState('7');
  const [reorderLevel, setReorderLevel] = useState('12');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [unitList, productList] = await Promise.all([
        apiRequest<UnitOfMeasure[]>('/products/units'),
        apiRequest<ProductWithStock[]>('/products?businessUnit=SARI_SARI_STORE'),
      ]);
      setUnits(unitList);
      setProducts(productList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load products.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    const resolvedCategory =
      category === 'Other' ? customCategory.trim() || 'Other' : category.trim();

    try {
      await apiRequest('/products', {
        method: 'POST',
        body: {
          businessUnitCode: 'SARI_SARI_STORE',
          name: name.trim(),
          category: resolvedCategory || undefined,
          purchaseUnitCode,
          baseUnitCode,
          conversionFactor: Number(conversionFactor),
          purchaseCost: Number(purchaseCost),
          sellingPrice: Number(sellingPrice),
          reorderLevel: Number(reorderLevel),
        },
      });
      setName('');
      setCustomCategory('');
      setSuccessMsg('Product added with explicit tingi-tingi unit conversion.');
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to create product.');
    }
  };

  const handleConfirmRestock = async (values: Record<string, string>) => {
    if (!restockTarget) return;
    const purchaseQuantity = Number(values.purchaseQuantity);
    if (!Number.isFinite(purchaseQuantity) || purchaseQuantity <= 0) return;

    setError(null);
    setSuccessMsg(null);
    try {
      const res = await apiRequest<{ addedBaseUnits: string }>(
        `/products/${restockTarget.id}/restock`,
        {
          method: 'POST',
          body: {
            purchaseQuantity,
            notes: values.notes?.trim() || undefined,
          },
        },
      );
      setSuccessMsg(
        `Added ${Number(res.addedBaseUnits)} ${restockTarget.baseUnit.code}(s) to ${restockTarget.name}.`,
      );
      setRestockTarget(null);
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to restock product.');
      setRestockTarget(null);
    }
  };

  const factorNum = Number(conversionFactor) || 1;
  const costPerSellUnit = (Number(purchaseCost) || 0) / factorNum;

  const filteredProducts = useMemo(() => {
    if (filterCategory === 'ALL') return products;
    return products.filter((p) => (p.category || 'Uncategorized') === filterCategory);
  }, [products, filterCategory]);

  const availableCategories = useMemo(() => {
    const set = new Set<string>();
    for (const c of SARI_SARI_CATEGORIES) set.add(c.value);
    for (const p of products) {
      if (p.category) set.add(p.category);
    }
    return Array.from(set);
  }, [products]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Sari-Sari Store Products</h2>
        <p className="text-sm text-slate-600">
          Supports wholesale purchases and tingi-tingi retail unit conversions (stock derived from
          the movement ledger).
        </p>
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

      <form
        onSubmit={handleCreateProduct}
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700">Product Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Shampoo Sachet"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            >
              {SARI_SARI_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
            {category === 'Other' && (
              <input
                type="text"
                value={customCategory}
                onChange={(e) => setCustomCategory(e.target.value)}
                placeholder="Type custom category name"
                className="mt-2 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            )}
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Buy Unit (from grocery)
            </label>
            <select
              value={purchaseUnitCode}
              onChange={(e) => setPurchaseUnitCode(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            >
              {units.map((u) => (
                <option key={u.id} value={u.code}>
                  {u.name} ({u.code})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Sell Unit (to customer)
            </label>
            <select
              value={baseUnitCode}
              onChange={(e) => setBaseUnitCode(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            >
              {units.map((u) => (
                <option key={u.id} value={u.code}>
                  {u.name} ({u.code})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              How many {baseUnitCode}(s) in 1 {purchaseUnitCode}?
            </label>
            <input
              type="number"
              step="0.0001"
              min="0.0001"
              required
              value={conversionFactor}
              onChange={(e) => setConversionFactor(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Cost per 1 {purchaseUnitCode} (₱)
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              required
              value={purchaseCost}
              onChange={(e) => setPurchaseCost(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Selling Price per 1 {baseUnitCode} (₱)
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              required
              value={sellingPrice}
              onChange={(e) => setSellingPrice(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Low-Stock Alert at ({baseUnitCode}s)
            </label>
            <input
              type="number"
              step="1"
              min="0"
              value={reorderLevel}
              onChange={(e) => setReorderLevel(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="flex flex-col gap-3 border-t border-slate-100 pt-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-slate-600">
            Preview: <strong>1 {purchaseUnitCode}</strong> ={' '}
            <strong>
              {factorNum} {baseUnitCode}(s)
            </strong>{' '}
            · Cost basis:{' '}
            <strong>
              {formatPHP(costPerSellUnit)}/{baseUnitCode}
            </strong>{' '}
            · Sell:{' '}
            <strong>
              {formatPHP(sellingPrice || 0)}/{baseUnitCode}
            </strong>
          </p>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-sarisari-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-sarisari-700"
          >
            <PackagePlus className="h-4 w-4" />
            Add Product
          </button>
        </div>
      </form>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setFilterCategory('ALL')}
          className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
            filterCategory === 'ALL'
              ? 'bg-sarisari-600 text-white'
              : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          All ({products.length})
        </button>
        {availableCategories.map((cat) => {
          const count = products.filter((p) => p.category === cat).length;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setFilterCategory(cat)}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                filterCategory === cat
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

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
          <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Product</th>
              <th className="px-4 py-3">Conversion</th>
              <th className="px-4 py-3">Sell Price</th>
              <th className="px-4 py-3">Current Stock</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                  Loading products…
                </td>
              </tr>
            ) : filteredProducts.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                  No Sari-Sari products in this category yet.
                </td>
              </tr>
            ) : (
              filteredProducts.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900">{p.name}</p>
                    {p.category && <p className="text-xs text-slate-500">{p.category}</p>}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    1 {p.purchaseUnit.code} = {Number(p.conversionFactor)} {p.baseUnit.code}
                  </td>
                  <td className="px-4 py-3 font-semibold text-slate-900">
                    {formatPHP(p.sellingPrice)} / {p.baseUnit.code}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        p.isLowStock
                          ? 'bg-amber-50 text-amber-800'
                          : 'bg-emerald-50 text-emerald-700'
                      }`}
                    >
                      {p.isLowStock && <AlertTriangle className="h-3.5 w-3.5" />}
                      {Number(p.currentStockBase)} {p.baseUnit.code}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => setRestockTarget(p)}
                      className="rounded-lg border border-sarisari-600/40 bg-sarisari-50 px-3 py-1.5 text-xs font-semibold text-sarisari-700 hover:bg-sarisari-100"
                    >
                      + Receive {p.purchaseUnit.code}
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <ActionModal
        open={Boolean(restockTarget)}
        title={restockTarget ? `Receive Stock — ${restockTarget.name}` : ''}
        description={
          restockTarget
            ? `1 ${restockTarget.purchaseUnit.code} = ${Number(
                restockTarget.conversionFactor,
              )} ${restockTarget.baseUnit.code}(s)`
            : undefined
        }
        confirmLabel="Add to Stock"
        fields={
          restockTarget
            ? [
                {
                  name: 'purchaseQuantity',
                  label: `Quantity received (${restockTarget.purchaseUnit.name}s)`,
                  type: 'number',
                  defaultValue: '1',
                  min: '0.0001',
                  step: '0.0001',
                  required: true,
                },
                {
                  name: 'notes',
                  label: 'Notes (optional)',
                  type: 'text',
                  placeholder: 'e.g., Grocery restock',
                },
              ]
            : []
        }
        onCancel={() => setRestockTarget(null)}
        onConfirm={handleConfirmRestock}
      />
    </div>
  );
}
