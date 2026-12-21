import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Copy,
  FileDown,
  Pencil,
  Plus,
  RotateCcw,
  Star,
  Trash2,
} from 'lucide-react';
import { ActionModal } from '../../components/ActionModal';
import { ApiError, apiRequest } from '../../lib/api-client';
import { formatManilaDateTime, formatPHP } from '../../lib/format';
import {
  GroceryListInvoice,
  GroceryListItem,
  GroceryListResponse,
  SharedCashSummary,
} from '../../types/domain';
import { useAuth } from '../auth/AuthContext';
import { GroceryReceiptModal } from './GroceryReceiptModal';

const FARE_STORAGE_KEY = 'fbms_balintawak_fare';

const DEFAULT_ALWAYS_STAPLES = [
  'Lumpia Wrapper',
  'Gulaman',
  'Intense Sugar',
  'Pork Giniling',
];

export function GroceryListPage() {
  const { user, hasPermission, reconnectVersion, liveSyncVersion } = useAuth();
  const canReadFinance = hasPermission('finance:read');
  const todayManila = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' });

  const [pageTab, setPageTab] = useState<'ACTIVE' | 'RECENT'>('ACTIVE');
  const [items, setItems] = useState<GroceryListItem[]>([]);
  const [historyInvoices, setHistoryInvoices] = useState<GroceryListInvoice[]>([]);
  const [historyDateFilter, setHistoryDateFilter] = useState<string>(todayManila);
  const [showAllHistoryDates, setShowAllHistoryDates] = useState(false);

  const [cashSummary, setCashSummary] = useState<SharedCashSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [fareInput, setFareInput] = useState<string>(() => {
    try {
      return localStorage.getItem(FARE_STORAGE_KEY) ?? '0';
    } catch {
      return '0';
    }
  });

  const [name, setName] = useState('');
  const [budgetAmount, setBudgetAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [isAlwaysNew, setIsAlwaysNew] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [filter, setFilter] = useState<'ALL' | 'TO_BUY' | 'BOUGHT' | 'ALWAYS'>('ALL');
  const [editTarget, setEditTarget] = useState<GroceryListItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<GroceryListItem | null>(null);
  const [deleteInvoiceTarget, setDeleteInvoiceTarget] = useState<GroceryListInvoice | null>(null);
  const [quickAddStaple, setQuickAddStaple] = useState<string | null>(null);
  const [addAlwaysModalOpen, setAddAlwaysModalOpen] = useState(false);
  const [confirmClearBought, setConfirmClearBought] = useState(false);
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [viewingSavedInvoice, setViewingSavedInvoice] = useState<GroceryListInvoice | null>(null);

  const nameInputRef = useRef<HTMLInputElement>(null);

  const handleFareChange = (val: string) => {
    setFareInput(val);
    try {
      localStorage.setItem(FARE_STORAGE_KEY, val);
    } catch {
      // ignore
    }
  };

  const fareAmount = useMemo(() => {
    const parsed = Number(fareInput);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  }, [fareInput]);

  const loadData = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const historyUrl = showAllHistoryDates
          ? '/grocery-list/history'
          : `/grocery-list/history?date=${historyDateFilter}`;

        const [listRes, historyRes, cashRes] = await Promise.all([
          apiRequest<GroceryListResponse>('/grocery-list'),
          apiRequest<GroceryListInvoice[]>(historyUrl),
          canReadFinance
            ? apiRequest<SharedCashSummary>('/finance/cash/summary').catch(() => null)
            : Promise.resolve(null),
        ]);
        setItems(listRes.items);
        setHistoryInvoices(historyRes);
        setCashSummary(cashRes);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load list.');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [canReadFinance, historyDateFilter, showAllHistoryDates],
  );

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  useEffect(() => {
    if (reconnectVersion === 0 && liveSyncVersion === 0) return;
    void loadData(true);
  }, [reconnectVersion, liveSyncVersion, loadData]);

  const budgetStats = useMemo(() => {
    let itemsCents = 0;
    let boughtCents = 0;
    let boughtCount = 0;
    let alwaysCount = 0;

    for (const item of items) {
      const cents = Math.round((Number(item.budgetAmount) || 0) * 100);
      itemsCents += cents;
      if (item.isBought) {
        boughtCents += cents;
        boughtCount += 1;
      }
      if (item.isAlwaysInList) {
        alwaysCount += 1;
      }
    }

    const fareCents = Math.round(fareAmount * 100);
    return {
      totalItems: items.length,
      boughtCount,
      remainingCount: items.length - boughtCount,
      alwaysCount,
      ingredientsTotal: itemsCents / 100,
      fareTotal: fareCents / 100,
      grandTotal: (itemsCents + fareCents) / 100,
      boughtTotal: boughtCents / 100,
      remainingBudget: (itemsCents - boughtCents) / 100,
    };
  }, [items, fareAmount]);

  const cashPoolBalance = cashSummary ? Number(cashSummary.physicalCashBalance) || 0 : null;
  const cashDifference =
    cashPoolBalance !== null ? cashPoolBalance - budgetStats.grandTotal : null;

  const alwaysItems = useMemo(() => items.filter((it) => it.isAlwaysInList), [items]);
  const missingStarterStaples = useMemo(() => {
    const existingLower = new Set(items.map((it) => it.name.trim().toLowerCase()));
    return DEFAULT_ALWAYS_STAPLES.filter((s) => !existingLower.has(s.toLowerCase()));
  }, [items]);

  const visibleItems = useMemo(() => {
    const filtered = items.filter((item) => {
      if (filter === 'TO_BUY') return !item.isBought;
      if (filter === 'BOUGHT') return item.isBought;
      if (filter === 'ALWAYS') return Boolean(item.isAlwaysInList);
      return true;
    });
    return [...filtered].sort((a, b) => Number(a.isBought) - Number(b.isBought));
  }, [items, filter]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const parsedBudget = Number(budgetAmount);
    if (!trimmedName || Number.isNaN(parsedBudget) || parsedBudget < 0) return;

    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      const created = await apiRequest<GroceryListItem>('/grocery-list', {
        method: 'POST',
        body: {
          name: trimmedName,
          budgetAmount: parsedBudget,
          notes: notes.trim() || undefined,
          isAlwaysInList: isAlwaysNew,
        },
      });
      setItems((prev) => [created, ...prev]);
      setName('');
      setBudgetAmount('');
      setNotes('');
      setIsAlwaysNew(false);
      nameInputRef.current?.focus();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Add failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickAddStapleConfirm = async (values: Record<string, string>) => {
    if (!quickAddStaple) return;
    const parsedBudget = Number(values.budgetAmount);
    if (Number.isNaN(parsedBudget) || parsedBudget < 0) return;
    const created = await apiRequest<GroceryListItem>('/grocery-list', {
      method: 'POST',
      body: {
        name: quickAddStaple,
        budgetAmount: parsedBudget,
        isAlwaysInList: true,
      },
    });
    setItems((prev) => [created, ...prev]);
    setQuickAddStaple(null);
  };

  const handleAddAlwaysModalConfirm = async (values: Record<string, string>) => {
    const trimmedName = (values.name || '').trim();
    const parsedBudget = Number(values.budgetAmount);
    if (!trimmedName || Number.isNaN(parsedBudget) || parsedBudget < 0) return;
    const created = await apiRequest<GroceryListItem>('/grocery-list', {
      method: 'POST',
      body: {
        name: trimmedName,
        budgetAmount: parsedBudget,
        notes: (values.notes || '').trim() || undefined,
        isAlwaysInList: true,
      },
    });
    setItems((prev) => [created, ...prev]);
    setAddAlwaysModalOpen(false);
  };

  const handleToggleAlways = async (item: GroceryListItem) => {
    const nextAlways = !item.isAlwaysInList;
    setItems((prev) =>
      prev.map((it) => (it.id === item.id ? { ...it, isAlwaysInList: nextAlways } : it)),
    );
    try {
      const updated = await apiRequest<GroceryListItem>(`/grocery-list/${item.id}`, {
        method: 'PATCH',
        body: { isAlwaysInList: nextAlways },
      });
      setItems((prev) => prev.map((it) => (it.id === item.id ? updated : it)));
    } catch {
      setItems((prev) =>
        prev.map((it) =>
          it.id === item.id ? { ...it, isAlwaysInList: item.isAlwaysInList } : it,
        ),
      );
    }
  };

  const handleCompleteTrip = async (action: 'copied' | 'printed') => {
    const backup = items;
    const keptAlways = items
      .filter((it) => it.isAlwaysInList)
      .map((it) => ({ ...it, isBought: false }));
    setItems(keptAlways);

    try {
      const res = await apiRequest<{
        invoice: GroceryListInvoice;
        removedCount: number;
        keptAlwaysCount: number;
      }>('/grocery-list/complete-trip', {
        method: 'POST',
        body: {
          fareAmount,
          outputType: action === 'copied' ? 'COPY_TEXT' : 'PDF',
        },
      });

      if (showAllHistoryDates || historyDateFilter === res.invoice.invoiceDate) {
        setHistoryInvoices((prev) => [res.invoice, ...prev]);
      }

      setNotice(action === 'copied' ? 'Copied & saved to Recent' : 'Saved to Recent');
    } catch (err) {
      setItems(backup);
      setError(err instanceof ApiError ? err.message : 'Save failed.');
    }
  };

  const handleQuickCopyBottom = async () => {
    const nowManila = new Date().toLocaleString('en-PH', {
      timeZone: 'Asia/Manila',
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });

    const sorted = [...items].sort((a, b) => Number(a.isBought) - Number(b.isBought));
    const lines: string[] = [
      '==============================',
      '   BALINTAWAK GROCERY INVOICE',
      `   ${nowManila}`,
      user?.fullName ? `   ${user.fullName}` : '',
      '------------------------------',
      ...sorted.map((it, idx) => {
        const mark = it.isBought ? '[x]' : '[ ]';
        const noteStr = it.notes ? ` (${it.notes})` : '';
        return `${idx + 1}. ${mark} ${it.name}${noteStr} - ${formatPHP(it.budgetAmount)}`;
      }),
      '------------------------------',
      `Subtotal: ${formatPHP(budgetStats.ingredientsTotal)}`,
      fareAmount > 0 ? `Fare: ${formatPHP(fareAmount)}` : '',
      `TOTAL: ${formatPHP(budgetStats.grandTotal)}`,
      '==============================',
    ].filter(Boolean);

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = lines.join('\n');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }

    await handleCompleteTrip('copied');
  };

  const handleToggleBought = async (item: GroceryListItem) => {
    const nextBought = !item.isBought;
    setItems((prev) =>
      prev.map((it) => (it.id === item.id ? { ...it, isBought: nextBought } : it)),
    );
    try {
      const updated = await apiRequest<GroceryListItem>(`/grocery-list/${item.id}`, {
        method: 'PATCH',
        body: { isBought: nextBought },
      });
      setItems((prev) => prev.map((it) => (it.id === item.id ? updated : it)));
    } catch {
      setItems((prev) =>
        prev.map((it) => (it.id === item.id ? { ...it, isBought: item.isBought } : it)),
      );
    }
  };

  const handleEditConfirm = async (values: Record<string, string>) => {
    if (!editTarget) return;
    const trimmedName = (values.name || '').trim();
    const parsedBudget = Number(values.budgetAmount);
    if (!trimmedName || Number.isNaN(parsedBudget) || parsedBudget < 0) return;

    const updated = await apiRequest<GroceryListItem>(`/grocery-list/${editTarget.id}`, {
      method: 'PATCH',
      body: {
        name: trimmedName,
        budgetAmount: parsedBudget,
        notes: (values.notes || '').trim() || null,
      },
    });
    setItems((prev) => prev.map((it) => (it.id === editTarget.id ? updated : it)));
    setEditTarget(null);
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    const targetId = deleteTarget.id;
    const backup = items;
    setDeleteTarget(null);
    setItems((prev) => prev.filter((it) => it.id !== targetId));
    try {
      await apiRequest(`/grocery-list/${targetId}`, { method: 'DELETE' });
    } catch {
      setItems(backup);
    }
  };

  const handleDeleteInvoiceConfirm = async () => {
    if (!deleteInvoiceTarget) return;
    const targetId = deleteInvoiceTarget.id;
    const backup = historyInvoices;
    setDeleteInvoiceTarget(null);
    setHistoryInvoices((prev) => prev.filter((inv) => inv.id !== targetId));
    try {
      await apiRequest(`/grocery-list/history/${targetId}`, { method: 'DELETE' });
    } catch {
      setHistoryInvoices(backup);
    }
  };

  const handleClearBought = async () => {
    const backup = items;
    setConfirmClearBought(false);
    setItems((prev) => prev.filter((it) => !it.isBought));
    try {
      await apiRequest('/grocery-list/clear-bought', { method: 'POST' });
    } catch {
      setItems(backup);
    }
  };

  const handleUncheckAll = async () => {
    const backup = items;
    setItems((prev) => prev.map((it) => ({ ...it, isBought: false })));
    try {
      await apiRequest('/grocery-list/uncheck-all', { method: 'POST' });
    } catch {
      setItems(backup);
    }
  };

  const isAnyReceiptOpen = receiptOpen || Boolean(viewingSavedInvoice);

  return (
    <>
      <div className={`space-y-6 ${isAnyReceiptOpen ? 'print:hidden' : ''}`}>
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-xl font-bold tracking-tight text-ink">Balintawak Grocery</h1>

          <div className="inline-flex rounded-lg border border-line bg-surface-subtle p-0.5">
            <button
              type="button"
              onClick={() => setPageTab('ACTIVE')}
              className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors duration-150 ${
                pageTab === 'ACTIVE'
                  ? 'bg-white text-ink shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              List ({items.length})
            </button>
            <button
              type="button"
              onClick={() => setPageTab('RECENT')}
              className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors duration-150 ${
                pageTab === 'RECENT'
                  ? 'bg-white text-ink shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              Recent ({historyInvoices.length})
            </button>
          </div>
        </div>

        {error && (
          <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800">
            {error}
          </div>
        )}
        {notice && (
          <div role="status" className="flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800">
            <span>{notice}</span>
            {pageTab === 'ACTIVE' && (
              <button
                type="button"
                onClick={() => setPageTab('RECENT')}
                className="text-xs font-semibold underline"
              >
                Open Recent
              </button>
            )}
          </div>
        )}

        {pageTab === 'ACTIVE' ? (
          <>
            {/* Single Ruled Budget Strip */}
            <section className="grid grid-cols-2 divide-y divide-line overflow-hidden rounded-xl border border-line bg-white lg:grid-cols-4 lg:divide-x lg:divide-y-0">
              <div className="p-4">
                <p className="text-xs font-medium text-ink-muted">Total Budget</p>
                <p className="mt-1 text-2xl font-bold text-ink tabular-nums">
                  {formatPHP(budgetStats.grandTotal)}
                </p>
              </div>
              <div className="border-l border-line p-4 lg:border-l-0">
                <p className="text-xs font-medium text-ink-muted">To Buy</p>
                <p className="mt-1 text-2xl font-bold text-amber-700 tabular-nums">
                  {formatPHP(budgetStats.remainingBudget)}
                </p>
              </div>
              <div className="p-4">
                <p className="text-xs font-medium text-ink-muted">Bought</p>
                <p className="mt-1 text-2xl font-bold text-emerald-700 tabular-nums">
                  {formatPHP(budgetStats.boughtTotal)}
                </p>
              </div>
              <div className="border-l border-line p-4 lg:border-l-0">
                <p className="text-xs font-medium text-ink-muted">Cash Pool</p>
                <p className="mt-1 text-2xl font-bold text-ink tabular-nums">
                  {cashPoolBalance !== null ? formatPHP(cashPoolBalance) : '—'}
                </p>
                {cashDifference !== null && (
                  <p
                    className={`mt-0.5 text-xs font-medium tabular-nums ${
                      cashDifference >= 0 ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    {cashDifference >= 0
                      ? `+${formatPHP(cashDifference)} left`
                      : `-${formatPHP(Math.abs(cashDifference))} short`}
                  </p>
                )}
              </div>
            </section>

            {/* Fare + Always Staples */}
            <section className="grid gap-4 lg:grid-cols-12">
              <div className="rounded-xl border border-line bg-white p-4 lg:col-span-3">
                <label className="block text-xs font-medium text-ink-muted">Fare (₱)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  inputMode="decimal"
                  placeholder="0"
                  value={fareInput}
                  onChange={(e) => handleFareChange(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-line-strong bg-white px-3 py-2 text-base font-semibold text-ink tabular-nums focus:border-ink focus:outline-none"
                />
              </div>

              <div className="rounded-xl border border-line bg-surface-subtle p-4 lg:col-span-9">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-ink">Always in List</span>
                  <button
                    type="button"
                    onClick={() => setAddAlwaysModalOpen(true)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-ink hover:underline"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add
                  </button>
                </div>

                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {alwaysItems.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setEditTarget(item)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-ink px-2.5 py-1.5 text-xs font-medium text-white hover:bg-ink/90"
                    >
                      <span>{item.name}</span>
                      <span className="text-white/75 tabular-nums">
                        {formatPHP(item.budgetAmount)}
                      </span>
                    </button>
                  ))}

                  {missingStarterStaples.map((staple) => (
                    <button
                      key={staple}
                      type="button"
                      onClick={() => setQuickAddStaple(staple)}
                      className="inline-flex items-center gap-1 rounded-lg border border-dashed border-line-strong bg-white px-2.5 py-1.5 text-xs font-medium text-ink hover:border-ink"
                    >
                      <Plus className="h-3 w-3" />
                      {staple}
                    </button>
                  ))}
                </div>
              </div>
            </section>

            {/* Quick-Add Row */}
            <form
              onSubmit={(e) => void handleAdd(e)}
              className="rounded-xl border border-line bg-white p-4"
            >
              <div className="grid gap-2.5 sm:grid-cols-12">
                <input
                  ref={nameInputRef}
                  type="text"
                  required
                  placeholder="Ingredient (e.g. Baboy, Sibuyas)"
                  aria-label="Ingredient name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="rounded-lg border border-line-strong px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none sm:col-span-5"
                />
                <input
                  type="number"
                  required
                  min="0"
                  step="0.01"
                  inputMode="decimal"
                  placeholder="Budget (₱)"
                  aria-label="Budget"
                  value={budgetAmount}
                  onChange={(e) => setBudgetAmount(e.target.value)}
                  className="rounded-lg border border-line-strong px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none sm:col-span-3"
                />
                <input
                  type="text"
                  placeholder="Note"
                  aria-label="Note"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="rounded-lg border border-line-strong px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none sm:col-span-2"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center justify-center gap-1 rounded-lg bg-ink px-4 py-2 text-sm font-semibold text-white hover:bg-ink/90 disabled:opacity-50 sm:col-span-2"
                >
                  <Plus className="h-4 w-4" />
                  Add
                </button>
              </div>
              <label className="mt-2.5 inline-flex items-center gap-2 text-xs text-ink-muted">
                <input
                  type="checkbox"
                  checked={isAlwaysNew}
                  onChange={(e) => setIsAlwaysNew(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-line-strong"
                />
                Always in list
              </label>
            </form>

            {/* Filter & Utilities */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-lg border border-line bg-surface-subtle p-0.5">
                {(
                  [
                    ['ALL', `All (${budgetStats.totalItems})`],
                    ['TO_BUY', `To Buy (${budgetStats.remainingCount})`],
                    ['BOUGHT', `Bought (${budgetStats.boughtCount})`],
                    ['ALWAYS', `Always (${budgetStats.alwaysCount})`],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setFilter(key)}
                    className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors duration-150 ${
                      filter === key
                        ? 'bg-white text-ink shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                        : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {budgetStats.boughtCount > 0 && (
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleUncheckAll()}
                    className="inline-flex items-center gap-1 rounded-lg border border-line bg-white px-2.5 py-1.5 text-xs font-medium text-ink-muted hover:text-ink"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Uncheck
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearBought(true)}
                    className="inline-flex items-center gap-1 rounded-lg border border-line bg-white px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50"
                  >
                    Clear Bought
                  </button>
                </div>
              )}
            </div>

            {/* Active Table + Bottom PDF Invoice Bar */}
            {loading ? (
              <div className="h-40 animate-pulse rounded-xl bg-surface-subtle" />
            ) : visibleItems.length === 0 ? (
              <div className="rounded-xl border border-line bg-surface-subtle p-8 text-center text-sm text-ink-muted">
                List is empty
              </div>
            ) : (
              <div className="overflow-hidden rounded-xl border border-line bg-white">
                <ul className="divide-y divide-line">
                  {visibleItems.map((item) => (
                    <li
                      key={item.id}
                      className={`flex items-center justify-between gap-2 px-4 py-3 transition-colors duration-150 ${
                        item.isBought ? 'bg-surface-subtle/70' : 'hover:bg-surface-subtle/40'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => void handleToggleBought(item)}
                        className="flex min-w-0 flex-1 items-center gap-3 text-left"
                      >
                        {item.isBought ? (
                          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                        ) : (
                          <Circle className="h-5 w-5 shrink-0 text-line-strong" />
                        )}
                        <div className="min-w-0">
                          <p
                            className={`truncate text-sm font-medium ${
                              item.isBought ? 'text-ink-subtle line-through' : 'text-ink'
                            }`}
                          >
                            {item.name}
                          </p>
                          {item.notes && (
                            <p className="truncate text-xs text-ink-muted">{item.notes}</p>
                          )}
                        </div>
                      </button>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleToggleAlways(item)}
                          aria-label="Toggle always in list"
                          className={`rounded-md p-1.5 transition-colors duration-150 ${
                            item.isAlwaysInList
                              ? 'text-karinderya-600'
                              : 'text-ink-subtle hover:text-ink'
                          }`}
                        >
                          <Star
                            className={`h-3.5 w-3.5 ${item.isAlwaysInList ? 'fill-current' : ''}`}
                          />
                        </button>
                        <span
                          className={`min-w-[4.5rem] text-right text-sm font-semibold tabular-nums ${
                            item.isBought ? 'text-ink-subtle line-through' : 'text-ink'
                          }`}
                        >
                          {formatPHP(item.budgetAmount)}
                        </span>
                        <button
                          type="button"
                          onClick={() => setEditTarget(item)}
                          aria-label={`Edit ${item.name}`}
                          className="rounded-md p-1.5 text-ink-subtle hover:text-ink"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(item)}
                          aria-label={`Delete ${item.name}`}
                          className="rounded-md p-1.5 text-ink-subtle hover:text-rose-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>

                <div className="space-y-1 border-t border-line bg-surface-subtle px-4 py-3 text-xs">
                  <div className="flex justify-between text-ink-muted">
                    <span>Ingredients</span>
                    <span className="font-medium text-ink tabular-nums">
                      {formatPHP(budgetStats.ingredientsTotal)}
                    </span>
                  </div>
                  <div className="flex justify-between text-ink-muted">
                    <span>Fare</span>
                    <span className="font-medium text-ink tabular-nums">
                      {formatPHP(budgetStats.fareTotal)}
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-line pt-1.5 text-sm font-bold text-ink">
                    <span>Total</span>
                    <span className="tabular-nums">{formatPHP(budgetStats.grandTotal)}</span>
                  </div>
                </div>

                {/* Bottom Action Section */}
                <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line bg-white px-4 py-3">
                  <button
                    type="button"
                    onClick={() => void handleQuickCopyBottom()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-line-strong bg-white px-3.5 py-2 text-xs font-semibold text-ink hover:bg-surface-subtle"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    Copy Text
                  </button>
                  <button
                    type="button"
                    onClick={() => setReceiptOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-ink px-4 py-2 text-xs font-semibold text-white hover:bg-ink/90"
                  >
                    <FileDown className="h-3.5 w-3.5" />
                    Make PDF Invoice
                  </button>
                </div>
              </div>
            )}
          </>
        ) : (
          /* Recent Grocery Lists Tab */
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  value={historyDateFilter}
                  onChange={(e) => {
                    setHistoryDateFilter(e.target.value);
                    setShowAllHistoryDates(false);
                  }}
                  aria-label="Date"
                  className="rounded-lg border border-line bg-white px-2.5 py-1.5 text-xs text-ink"
                />
                <button
                  type="button"
                  onClick={() => {
                    setHistoryDateFilter(todayManila);
                    setShowAllHistoryDates(false);
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                    !showAllHistoryDates && historyDateFilter === todayManila
                      ? 'bg-ink text-white'
                      : 'border border-line bg-white text-ink-muted hover:text-ink'
                  }`}
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => setShowAllHistoryDates(true)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                    showAllHistoryDates
                      ? 'bg-ink text-white'
                      : 'border border-line bg-white text-ink-muted hover:text-ink'
                  }`}
                >
                  All
                </button>
              </div>
            </div>

            {historyInvoices.length === 0 ? (
              <div className="rounded-xl border border-line bg-surface-subtle p-8 text-center text-sm text-ink-muted">
                No saved lists
              </div>
            ) : (
              <div className="space-y-3">
                {historyInvoices.map((inv) => (
                  <article key={inv.id} className="overflow-hidden rounded-xl border border-line bg-white">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-subtle px-4 py-2.5">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-semibold text-ink">{inv.invoiceDate}</span>
                        <span className="text-ink-muted">
                          {formatManilaDateTime(inv.createdAt)}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setViewingSavedInvoice(inv)}
                          className="rounded-md bg-ink px-2.5 py-1 text-xs font-semibold text-white hover:bg-ink/90"
                        >
                          PDF
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteInvoiceTarget(inv)}
                          aria-label="Delete invoice"
                          className="rounded-md p-1 text-ink-subtle hover:text-rose-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <ul className="divide-y divide-line px-4 py-1">
                      {inv.items.map((item, idx) => (
                        <li
                          key={`${inv.id}-${idx}`}
                          className="flex items-center justify-between py-2 text-xs"
                        >
                          <span className="font-medium text-ink">
                            {idx + 1}. {item.name}
                          </span>
                          <span className="font-semibold text-ink tabular-nums">
                            {formatPHP(item.budgetAmount)}
                          </span>
                        </li>
                      ))}
                    </ul>

                    <div className="flex items-center justify-between border-t border-line bg-surface-subtle px-4 py-2 text-xs">
                      <span className="text-ink-muted">
                        Fare {formatPHP(inv.fareAmount)}
                      </span>
                      <span className="text-sm font-bold text-ink tabular-nums">
                        {formatPHP(inv.totalBudget)}
                      </span>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        <ActionModal
          open={Boolean(quickAddStaple)}
          title={quickAddStaple ?? 'Add Staple'}
          confirmLabel="Add"
          fields={[
            {
              name: 'budgetAmount',
              label: 'Budget (₱)',
              type: 'number',
              placeholder: '200',
              min: '0',
              step: '0.01',
              required: true,
            },
          ]}
          onCancel={() => setQuickAddStaple(null)}
          onConfirm={handleQuickAddStapleConfirm}
        />

        <ActionModal
          open={addAlwaysModalOpen}
          title="Always in List"
          confirmLabel="Save"
          fields={[
            { name: 'name', label: 'Ingredient', type: 'text', required: true },
            {
              name: 'budgetAmount',
              label: 'Budget (₱)',
              type: 'number',
              min: '0',
              step: '0.01',
              required: true,
            },
          ]}
          onCancel={() => setAddAlwaysModalOpen(false)}
          onConfirm={handleAddAlwaysModalConfirm}
        />

        <ActionModal
          open={Boolean(editTarget)}
          title="Edit Item"
          confirmLabel="Save"
          fields={
            editTarget
              ? [
                  {
                    name: 'name',
                    label: 'Ingredient',
                    type: 'text',
                    defaultValue: editTarget.name,
                    required: true,
                  },
                  {
                    name: 'budgetAmount',
                    label: 'Budget (₱)',
                    type: 'number',
                    defaultValue: String(Number(editTarget.budgetAmount)),
                    min: '0',
                    step: '0.01',
                    required: true,
                  },
                  {
                    name: 'notes',
                    label: 'Note',
                    type: 'text',
                    defaultValue: editTarget.notes ?? '',
                  },
                ]
              : []
          }
          onCancel={() => setEditTarget(null)}
          onConfirm={handleEditConfirm}
        />

        <ActionModal
          open={Boolean(deleteTarget)}
          title="Remove Item"
          description={deleteTarget ? `Remove "${deleteTarget.name}"?` : ''}
          confirmLabel="Remove"
          danger
          onCancel={() => setDeleteTarget(null)}
          onConfirm={handleDeleteConfirm}
        />

        <ActionModal
          open={Boolean(deleteInvoiceTarget)}
          title="Delete Invoice"
          description={deleteInvoiceTarget ? `Delete ${deleteInvoiceTarget.invoiceDate}?` : ''}
          confirmLabel="Delete"
          danger
          onCancel={() => setDeleteInvoiceTarget(null)}
          onConfirm={handleDeleteInvoiceConfirm}
        />

        <ActionModal
          open={confirmClearBought}
          title="Clear Bought"
          description={`Remove ${budgetStats.boughtCount} bought item(s)?`}
          confirmLabel="Clear"
          danger
          onCancel={() => setConfirmClearBought(false)}
          onConfirm={handleClearBought}
        />
      </div>

      <GroceryReceiptModal
        open={receiptOpen}
        items={items}
        fareAmount={fareAmount}
        preparedBy={user?.fullName}
        cashPoolBalance={cashPoolBalance}
        onClose={() => setReceiptOpen(false)}
        onCompleteTrip={handleCompleteTrip}
      />

      <GroceryReceiptModal
        open={Boolean(viewingSavedInvoice)}
        items={viewingSavedInvoice?.items ?? []}
        fareAmount={viewingSavedInvoice ? Number(viewingSavedInvoice.fareAmount) || 0 : 0}
        preparedBy={viewingSavedInvoice?.preparedByName}
        cashPoolBalance={null}
        timestampLabel={
          viewingSavedInvoice ? formatManilaDateTime(viewingSavedInvoice.createdAt) : undefined
        }
        readOnlyHistory
        onClose={() => setViewingSavedInvoice(null)}
      />
    </>
  );
}
