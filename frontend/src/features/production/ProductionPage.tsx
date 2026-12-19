import React, { useCallback, useEffect, useState } from 'react';
import { ChefHat, CheckCircle2 } from 'lucide-react';
import { ActionModal } from '../../components/ActionModal';
import { ApiError, apiRequest } from '../../lib/api-client';
import { ProductionBatch, UnitOfMeasure } from '../../types/domain';

export function ProductionPage() {
  const [batches, setBatches] = useState<ProductionBatch[]>([]);
  const [units, setUnits] = useState<UnitOfMeasure[]>([]);
  const [productLabel, setProductLabel] = useState('Lumpiang shanghai');
  const [quantityProduced, setQuantityProduced] = useState('250');
  const [unitCode, setUnitCode] = useState('pc');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [adjTarget, setAdjTarget] = useState<{
    batch: ProductionBatch;
    type: 'SOLD' | 'FAMILY_CONSUMPTION' | 'SPOILED';
  } | null>(null);

  const loadData = useCallback(async () => {
    setError(null);
    try {
      const [batchList, unitList] = await Promise.all([
        apiRequest<ProductionBatch[]>('/production/batches'),
        apiRequest<UnitOfMeasure[]>('/products/units'),
      ]);
      setBatches(batchList);
      setUnits(unitList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load production batches.');
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleCreateBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setSuccessMsg(null);
    try {
      await apiRequest('/production/batches', {
        method: 'POST',
        body: {
          productLabel: productLabel.trim(),
          quantityProduced: Number(quantityProduced),
          unitCode,
          notes: notes.trim() || undefined,
        },
      });
      setNotes('');
      setSuccessMsg('Production batch recorded.');
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to record batch.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmAdjust = async (values: Record<string, string>) => {
    if (!adjTarget) return;
    const quantity = Number(values.quantity);
    if (!Number.isFinite(quantity) || quantity <= 0) return;

    const label =
      adjTarget.type === 'SOLD'
        ? 'Sold'
        : adjTarget.type === 'FAMILY_CONSUMPTION'
          ? 'Family Consumption'
          : 'Spoiled';

    setError(null);
    setSuccessMsg(null);
    try {
      await apiRequest(`/production/batches/${adjTarget.batch.id}/adjustments`, {
        method: 'POST',
        body: {
          adjustmentType: adjTarget.type,
          quantity,
          reason: values.reason?.trim() || undefined,
        },
      });
      setSuccessMsg(`Recorded ${quantity} ${adjTarget.batch.unit.code} as ${label}.`);
      setAdjTarget(null);
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to record adjustment.');
      setAdjTarget(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-karinderya-100 text-karinderya-700">
            <ChefHat className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-slate-900">Food Production &amp; Batches</h2>
            <p className="text-sm text-slate-600">
              Remaining = Produced − Sold − Family Consumption − Spoiled − Other
            </p>
          </div>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => {
              setProductLabel('Lumpiang shanghai');
              setQuantityProduced('250');
              setUnitCode('pc');
            }}
            className="rounded-xl border border-karinderya-600/30 bg-karinderya-50 px-3 py-2 text-xs font-semibold text-karinderya-700 hover:bg-karinderya-100"
          >
            Preset: Lumpiang Shanghai (250 pcs)
          </button>
          <button
            type="button"
            onClick={() => {
              setProductLabel('Palamig');
              setQuantityProduced('1');
              setUnitCode('batch');
            }}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Preset: Palamig (1 batch)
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

      <form
        onSubmit={handleCreateBatch}
        className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-5"
      >
        <input
          type="text"
          required
          value={productLabel}
          onChange={(e) => setProductLabel(e.target.value)}
          placeholder="Prepared food"
          className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
        />
        <input
          type="number"
          step="0.001"
          min="0.001"
          required
          value={quantityProduced}
          onChange={(e) => setQuantityProduced(e.target.value)}
          placeholder="Quantity produced"
          className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
        />
        <select
          value={unitCode}
          onChange={(e) => setUnitCode(e.target.value)}
          className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
        >
          {units.map((u) => (
            <option key={u.id} value={u.code}>
              {u.name} ({u.code})
            </option>
          ))}
        </select>
        <input
          type="text"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Notes (optional)"
          className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
        />
        <button
          type="submit"
          disabled={submitting}
          className="rounded-xl bg-karinderya-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-karinderya-700 disabled:opacity-50"
        >
          Record Batch
        </button>
      </form>

      <div className="grid gap-4 md:grid-cols-2">
        {batches.length === 0 ? (
          <p className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500 md:col-span-2">
            No production batches recorded yet.
          </p>
        ) : (
          batches.map((b) => (
            <div key={b.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xs text-slate-500">{b.businessDate}</p>
                  <h3 className="text-base font-bold text-slate-900">{b.productLabel}</h3>
                </div>
                <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">
                  Remaining: {Number(b.remainingQuantity)} {b.unit.code}
                </span>
              </div>

              <div className="mt-3 grid grid-cols-4 gap-2 rounded-xl bg-slate-50 p-3 text-center text-xs">
                <div>
                  <p className="text-slate-500">Produced</p>
                  <p className="font-bold text-slate-900">{Number(b.quantityProduced)}</p>
                </div>
                <div>
                  <p className="text-slate-500">Sold</p>
                  <p className="font-bold text-emerald-700">{Number(b.soldQuantity)}</p>
                </div>
                <div>
                  <p className="text-slate-500">Family</p>
                  <p className="font-bold text-indigo-700">{Number(b.familyConsumptionQuantity)}</p>
                </div>
                <div>
                  <p className="text-slate-500">Spoiled</p>
                  <p className="font-bold text-rose-700">{Number(b.spoiledQuantity)}</p>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setAdjTarget({ batch: b, type: 'SOLD' })}
                  className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                >
                  + Sold
                </button>
                <button
                  type="button"
                  onClick={() => setAdjTarget({ batch: b, type: 'FAMILY_CONSUMPTION' })}
                  className="rounded-lg border border-indigo-300 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-800 hover:bg-indigo-100"
                >
                  + Family Consumption
                </button>
                <button
                  type="button"
                  onClick={() => setAdjTarget({ batch: b, type: 'SPOILED' })}
                  className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-800 hover:bg-rose-100"
                >
                  + Spoiled
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      <ActionModal
        open={Boolean(adjTarget)}
        title={
          adjTarget
            ? `${
                adjTarget.type === 'SOLD'
                  ? 'Record Sold'
                  : adjTarget.type === 'FAMILY_CONSUMPTION'
                    ? 'Record Family Consumption'
                    : 'Record Spoiled'
              } — ${adjTarget.batch.productLabel}`
            : ''
        }
        description={
          adjTarget
            ? `Remaining: ${Number(adjTarget.batch.remainingQuantity)} ${adjTarget.batch.unit.code}(s)${
                adjTarget.type === 'FAMILY_CONSUMPTION'
                  ? ' · Not counted as customer sales revenue.'
                  : ''
              }`
            : undefined
        }
        confirmLabel="Save"
        danger={adjTarget?.type === 'SPOILED'}
        fields={
          adjTarget
            ? [
                {
                  name: 'quantity',
                  label: `Quantity (${adjTarget.batch.unit.code}s)`,
                  type: 'number',
                  min: '0.001',
                  step: '0.001',
                  required: true,
                },
                {
                  name: 'reason',
                  label: 'Notes (optional)',
                  type: 'text',
                },
              ]
            : []
        }
        onCancel={() => setAdjTarget(null)}
        onConfirm={handleConfirmAdjust}
      />
    </div>
  );
}
