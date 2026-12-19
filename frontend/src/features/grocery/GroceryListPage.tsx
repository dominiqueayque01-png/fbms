import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bus,
  CheckCircle2,
  Circle,
  Copy,
  FileDown,
  History,
  Pencil,
  Plus,
  ReceiptText,
  RotateCcw,
  ShoppingCart,
  Star,
  Trash2,
  Wallet,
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

  // Main page tab: Active Grocery List vs Recent Grocery Lists
  const [pageTab, setPageTab] = useState<'ACTIVE' | 'RECENT'>('ACTIVE');

  const [items, setItems] = useState<GroceryListItem[]>([]);
  const [historyInvoices, setHistoryInvoices] = useState<GroceryListInvoice[]>([]);
  const [historyDateFilter, setHistoryDateFilter] = useState<string>(todayManila);
  const [showAllHistoryDates, setShowAllHistoryDates] = useState(false);

  const [cashSummary, setCashSummary] = useState<SharedCashSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Market Fare / Pamasahe (persisted locally so regular fare stays pre-filled)
  const [fareInput, setFareInput] = useState<string>(() => {
    try {
      return localStorage.getItem(FARE_STORAGE_KEY) ?? '0';
    } catch {
      return '0';
    }
  });

  // Quick-add form (ingredient name + budget only — no kilo/measurement fields)
  const [name, setName] = useState('');
  const [budgetAmount, setBudgetAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [isAlwaysNew, setIsAlwaysNew] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Filter & modals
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
      // ignore storage errors
    }
  };

  const fareAmount = useMemo(() => {
    const parsed = Number(fareInput);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  }, [fareInput]);

  const loadData = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoading(true);
      }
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
        setError(err instanceof Error ? err.message : 'Failed to load grocery list.');
      } finally {
        if (!silent) {
          setLoading(false);
        }
      }
    },
    [canReadFinance, historyDateFilter, showAllHistoryDates],
  );

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  // Silent live refresh when another device updates the list
  useEffect(() => {
    if (reconnectVersion === 0 && liveSyncVersion === 0) return;
    void loadData(true);
  }, [reconnectVersion, liveSyncVersion, loadData]);

  // Automatic live budgeting computed directly from current items + fare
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
    const remainingCents = itemsCents - boughtCents;

    return {
      totalItems: items.length,
      boughtCount,
      remainingCount: items.length - boughtCount,
      alwaysCount,
      ingredientsTotal: itemsCents / 100,
      fareTotal: fareCents / 100,
      grandTotal: (itemsCents + fareCents) / 100,
      boughtTotal: boughtCents / 100,
      remainingBudget: remainingCents / 100,
    };
  }, [items, fareAmount]);

  const cashPoolBalance = cashSummary ? Number(cashSummary.physicalCashBalance) || 0 : null;
  const cashDifference =
    cashPoolBalance !== null ? cashPoolBalance - budgetStats.grandTotal : null;

  // Always-in-the-list items currently saved + suggested starter staples not yet added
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
    if (!trimmedName || Number.isNaN(parsedBudget) || parsedBudget < 0) {
      setError('Please enter an ingredient name and a valid budget amount.');
      return;
    }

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
      setError(err instanceof ApiError ? err.message : 'Failed to add ingredient.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickAddStapleConfirm = async (values: Record<string, string>) => {
    if (!quickAddStaple) return;
    const parsedBudget = Number(values.budgetAmount);
    if (Number.isNaN(parsedBudget) || parsedBudget < 0) {
      throw new Error('Please enter a valid budget amount.');
    }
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
    if (!trimmedName || Number.isNaN(parsedBudget) || parsedBudget < 0) {
      throw new Error('Please enter a valid ingredient name and budget.');
    }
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
    } catch (err) {
      setItems((prev) =>
        prev.map((it) =>
          it.id === item.id ? { ...it, isAlwaysInList: item.isAlwaysInList } : it,
        ),
      );
      setError(err instanceof ApiError ? err.message : 'Failed to update always-in-list option.');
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

      // Prepend newly saved invoice into Recent Grocery Lists immediately
      if (showAllHistoryDates || historyDateFilter === res.invoice.invoiceDate) {
        setHistoryInvoices((prev) => [res.invoice, ...prev]);
      }

      const verb = action === 'copied' ? 'Invoice text copied!' : 'PDF invoice saved!';
      setNotice(
        res.keptAlwaysCount > 0
          ? `${verb} Saved to Recent Grocery Lists for today, cleared ${res.removedCount} one-time item(s), and kept ${res.keptAlwaysCount} ★ Always item(s).`
          : `${verb} Saved to Recent Grocery Lists for today and cleared ${res.removedCount} item(s) from the table.`,
      );
    } catch (err) {
      setItems(backup);
      setError(err instanceof ApiError ? err.message : 'Failed to save invoice and clear list.');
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
      user?.fullName ? `   Prepared by: ${user.fullName}` : '',
      '------------------------------',
      ...sorted.map((it, idx) => {
        const mark = it.isBought ? '[x]' : '[ ]';
        const noteStr = it.notes ? ` (${it.notes})` : '';
        return `${idx + 1}. ${mark} ${it.name}${noteStr} - ${formatPHP(it.budgetAmount)}`;
      }),
      '------------------------------',
      `Items: ${sorted.length}`,
      `Ingredients Subtotal: ${formatPHP(budgetStats.ingredientsTotal)}`,
      fareAmount > 0 ? `Fare (Pamasahe): ${formatPHP(fareAmount)}` : '',
      `TOTAL BUDGET: ${formatPHP(budgetStats.grandTotal)}`,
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
    } catch (err) {
      setItems((prev) =>
        prev.map((it) => (it.id === item.id ? { ...it, isBought: item.isBought } : it)),
      );
      setError(err instanceof ApiError ? err.message : 'Failed to update item status.');
    }
  };

  const handleEditConfirm = async (values: Record<string, string>) => {
    if (!editTarget) return;
    const trimmedName = (values.name || '').trim();
    const parsedBudget = Number(values.budgetAmount);
    if (!trimmedName || Number.isNaN(parsedBudget) || parsedBudget < 0) {
      throw new Error('Please enter a valid ingredient name and budget.');
    }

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
    } catch (err) {
      setItems(backup);
      setError(err instanceof ApiError ? err.message : 'Failed to delete item.');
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
    } catch (err) {
      setHistoryInvoices(backup);
      setError(err instanceof ApiError ? err.message : 'Failed to delete saved invoice.');
    }
  };

  const handleClearBought = async () => {
    const backup = items;
    setConfirmClearBought(false);
    setItems((prev) => prev.filter((it) => !it.isBought));
    try {
      await apiRequest('/grocery-list/clear-bought', { method: 'POST' });
    } catch (err) {
      setItems(backup);
      setError(err instanceof ApiError ? err.message : 'Failed to clear bought items.');
    }
  };

  const handleUncheckAll = async () => {
    const backup = items;
    setItems((prev) => prev.map((it) => ({ ...it, isBought: false })));
    try {
      await apiRequest('/grocery-list/uncheck-all', { method: 'POST' });
    } catch (err) {
      setItems(backup);
      setError(err instanceof ApiError ? err.message : 'Failed to uncheck items.');
    }
  };

  const isAnyReceiptOpen = receiptOpen || Boolean(viewingSavedInvoice);

  return (
    <>
      <div className={`space-y-6 ${isAnyReceiptOpen ? 'print:hidden' : ''}`}>
        {/* Header & Top Page Tabs */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-xl font-bold text-slate-900">
              <ShoppingCart className="h-5 w-5 text-karinderya-600" />
              Balintawak Grocery List
            </h2>
            <p className="text-sm text-slate-600">
              List ingredients &amp; fare, make a PDF invoice, and view saved lists for the day.
            </p>
          </div>

          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
            <button
              type="button"
              onClick={() => setPageTab('ACTIVE')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                pageTab === 'ACTIVE'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <ShoppingCart className="h-3.5 w-3.5" />
              Active List ({items.length})
            </button>
            <button
              type="button"
              onClick={() => setPageTab('RECENT')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                pageTab === 'RECENT'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <History className="h-3.5 w-3.5" />
              Recent Grocery Lists ({historyInvoices.length})
            </button>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
          >
            {error}
          </div>
        )}

        {notice && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
          >
            <span>{notice}</span>
            {pageTab === 'ACTIVE' && (
              <button
                type="button"
                onClick={() => setPageTab('RECENT')}
                className="rounded-lg bg-emerald-700 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-800"
              >
                View Recent Grocery Lists
              </button>
            )}
          </div>
        )}

        {pageTab === 'ACTIVE' ? (
          <>
            {/* Automatic Budgeting Summary Cards */}
            <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <p className="text-xs font-semibold uppercase text-slate-500">
                  Total Market Budget
                </p>
                <p className="mt-1 text-2xl font-bold text-slate-900">
                  {formatPHP(budgetStats.grandTotal)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Ingredients {formatPHP(budgetStats.ingredientsTotal)} + Fare{' '}
                  {formatPHP(budgetStats.fareTotal)}
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <p className="text-xs font-semibold uppercase text-slate-500">
                  Remaining Ingredients
                </p>
                <p className="mt-1 text-2xl font-bold text-amber-700">
                  {formatPHP(budgetStats.remainingBudget)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {budgetStats.remainingCount} item{budgetStats.remainingCount === 1 ? '' : 's'}{' '}
                  left to buy
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <p className="text-xs font-semibold uppercase text-slate-500">Already Bought</p>
                <p className="mt-1 text-2xl font-bold text-emerald-700">
                  {formatPHP(budgetStats.boughtTotal)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {budgetStats.boughtCount} of {budgetStats.totalItems} checked
                </p>
              </div>

              {cashPoolBalance !== null && cashDifference !== null && (
                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                  <p className="flex items-center gap-1.5 text-xs font-semibold uppercase text-slate-500">
                    <Wallet className="h-3.5 w-3.5" />
                    Shared Cash Pool
                  </p>
                  <p className="mt-1 text-2xl font-bold text-slate-900">
                    {formatPHP(cashPoolBalance)}
                  </p>
                  <p
                    className={`mt-1 text-xs font-medium ${
                      cashDifference >= 0 ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    {cashDifference >= 0
                      ? `${formatPHP(cashDifference)} left after market`
                      : `Short by ${formatPHP(Math.abs(cashDifference))}`}
                  </p>
                </div>
              )}
            </section>

            {/* Fare Section + Always in the List Button Section */}
            <section className="grid gap-4 lg:grid-cols-12">
              {/* Fare (Pamasahe) Card */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:col-span-4">
                <div className="flex items-center gap-2">
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                    <Bus className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">Fare (Pamasahe)</h3>
                    <p className="text-xs text-slate-500">Added automatically to invoice total</p>
                  </div>
                </div>
                <div className="mt-3">
                  <label className="block text-xs font-semibold text-slate-700">
                    Balintawak Roundtrip Fare (₱)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    inputMode="decimal"
                    placeholder="e.g., 150"
                    value={fareInput}
                    onChange={(e) => handleFareChange(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-900"
                  />
                </div>
              </div>

              {/* Always in the List Button Section */}
              <div className="rounded-2xl border border-indigo-200/80 bg-indigo-50/40 p-4 shadow-sm lg:col-span-8">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700">
                      <Star className="h-4 w-4" />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">Always in the List</h3>
                      <p className="text-xs text-slate-600">
                        Stays automatically after you make a PDF invoice or copy text
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAddAlwaysModalOpen(true)}
                    className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Always Item
                  </button>
                </div>

                <div className="mt-3 flex flex-wrap gap-2">
                  {alwaysItems.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setEditTarget(item)}
                      title="Tap to edit budget"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700"
                    >
                      <span>★ {item.name}</span>
                      <span className="rounded-md bg-indigo-500/80 px-1.5 py-0.5 text-[11px] tabular-nums">
                        {formatPHP(item.budgetAmount)}
                      </span>
                    </button>
                  ))}

                  {missingStarterStaples.map((staple) => (
                    <button
                      key={staple}
                      type="button"
                      onClick={() => setQuickAddStaple(staple)}
                      className="inline-flex items-center gap-1 rounded-xl border border-dashed border-indigo-300 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-50"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      {staple}
                    </button>
                  ))}
                </div>
              </div>
            </section>

            {/* Quick-Add Ingredient Form */}
            <form
              onSubmit={(e) => void handleAdd(e)}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <h3 className="text-sm font-semibold text-slate-900">Add Ingredient to Buy</h3>
              <div className="mt-3 grid gap-3 sm:grid-cols-12">
                <div className="sm:col-span-5">
                  <label className="block text-xs font-semibold text-slate-700">
                    Ingredient Name
                  </label>
                  <input
                    ref={nameInputRef}
                    type="text"
                    required
                    placeholder="e.g., Baboy, Sibuyas, Bawang, Kamatis"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-xs font-semibold text-slate-700">Budget (₱)</label>
                  <input
                    type="number"
                    required
                    min="0"
                    step="0.01"
                    inputMode="decimal"
                    placeholder="e.g., 500"
                    value={budgetAmount}
                    onChange={(e) => setBudgetAmount(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    Note (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g., Liempo"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                  />
                </div>
                <div className="flex items-end sm:col-span-2">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-karinderya-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-karinderya-700 disabled:opacity-50"
                  >
                    <Plus className="h-4 w-4" />
                    Add
                  </button>
                </div>
              </div>
              <label className="mt-3 inline-flex items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={isAlwaysNew}
                  onChange={(e) => setIsAlwaysNew(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300"
                />
                Always in list (stays after PDF invoice — e.g., Lumpia Wrapper, Gulaman, Intense
                Sugar, Pork Giniling)
              </label>
            </form>

            {/* Filter Tabs & Quick Utilities */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    ['ALL', `All (${budgetStats.totalItems})`],
                    ['TO_BUY', `To Buy (${budgetStats.remainingCount})`],
                    ['BOUGHT', `Bought (${budgetStats.boughtCount})`],
                    ['ALWAYS', `★ Always (${budgetStats.alwaysCount})`],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setFilter(key)}
                    className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
                      filter === key
                        ? 'bg-slate-900 text-white'
                        : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {budgetStats.boughtCount > 0 && (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void handleUncheckAll()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Uncheck All
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearBought(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Clear Bought ({budgetStats.boughtCount})
                  </button>
                </div>
              )}
            </div>

            {/* Active Grocery Table + Bottom Make PDF Invoice Section */}
            {loading ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                Loading grocery list…
              </div>
            ) : visibleItems.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
                <ShoppingCart className="mx-auto h-8 w-8 text-slate-300" />
                <p className="mt-2 text-sm font-medium text-slate-700">
                  {items.length === 0
                    ? 'Your Balintawak grocery table is empty.'
                    : 'No ingredients match this filter.'}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {items.length === 0
                    ? 'Add ingredients above, or view your saved lists in the Recent Grocery Lists tab.'
                    : 'Switch tabs to view your other items.'}
                </p>
              </div>
            ) : (
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <ul className="divide-y divide-slate-100">
                  {visibleItems.map((item) => (
                    <li
                      key={item.id}
                      className={`flex items-center justify-between gap-3 px-4 py-3.5 transition-colors ${
                        item.isBought ? 'bg-emerald-50/50' : 'hover:bg-slate-50/70'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => void handleToggleBought(item)}
                        className="flex min-w-0 flex-1 items-center gap-3 text-left"
                      >
                        {item.isBought ? (
                          <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-600" />
                        ) : (
                          <Circle className="h-6 w-6 shrink-0 text-slate-300" />
                        )}
                        <div className="min-w-0">
                          <p
                            className={`truncate text-sm font-semibold ${
                              item.isBought ? 'text-slate-400 line-through' : 'text-slate-900'
                            }`}
                          >
                            {item.name}
                          </p>
                          {item.notes && (
                            <p className="truncate text-xs text-slate-500">{item.notes}</p>
                          )}
                        </div>
                      </button>

                      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
                        <button
                          type="button"
                          onClick={() => void handleToggleAlways(item)}
                          title={
                            item.isAlwaysInList
                              ? 'Always in list — stays after PDF invoice'
                              : 'Mark as Always in list so it stays after PDF invoice'
                          }
                          className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors ${
                            item.isAlwaysInList
                              ? 'bg-indigo-100 text-indigo-800 hover:bg-indigo-200'
                              : 'border border-slate-200 bg-white text-slate-500 hover:bg-slate-100 hover:text-slate-700'
                          }`}
                        >
                          {item.isAlwaysInList ? '★ Always' : '☆ Always?'}
                        </button>
                        <span
                          className={`text-sm font-bold tabular-nums ${
                            item.isBought ? 'text-emerald-700 line-through' : 'text-slate-900'
                          }`}
                        >
                          {formatPHP(item.budgetAmount)}
                        </span>
                        <button
                          type="button"
                          onClick={() => setEditTarget(item)}
                          className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          aria-label={`Edit ${item.name}`}
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(item)}
                          className="rounded-lg p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-700"
                          aria-label={`Delete ${item.name}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>

                {/* Automatic Running Total Footer */}
                <div className="space-y-1 border-t border-slate-200 bg-slate-50 px-4 py-3 text-sm">
                  <div className="flex items-center justify-between text-xs text-slate-600">
                    <span>Ingredients Subtotal</span>
                    <span className="font-semibold tabular-nums">
                      {formatPHP(budgetStats.ingredientsTotal)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-600">
                    <span>Fare (Pamasahe)</span>
                    <span className="font-semibold tabular-nums">
                      {formatPHP(budgetStats.fareTotal)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-t border-slate-200 pt-1.5 font-bold text-slate-900">
                    <span>Total Market Budget</span>
                    <span className="tabular-nums">{formatPHP(budgetStats.grandTotal)}</span>
                  </div>
                </div>

                {/* Bottom Action Section: Make PDF Invoice / Copy Text */}
                <div className="flex flex-col gap-2 border-t border-slate-200 bg-white px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-xs text-slate-500">
                    Saves this list to <strong>Recent Grocery Lists</strong> for today and clears
                    one-time items from the table.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void handleQuickCopyBottom()}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Copy className="h-4 w-4" />
                      Copy Text Invoice
                    </button>
                    <button
                      type="button"
                      onClick={() => setReceiptOpen(true)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-slate-800"
                    >
                      <FileDown className="h-4 w-4" />
                      Make PDF Invoice
                    </button>
                  </div>
                </div>
              </div>
            )}
          </>
        ) : (
          /* RECENT GROCERY LISTS TAB */
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Saved Grocery Invoices{' '}
                  {showAllHistoryDates ? '(All Dates)' : `(${historyDateFilter})`}
                </h3>
                <p className="text-xs text-slate-500">
                  Every list you turn into a PDF or copy is automatically saved here by date.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="date"
                  value={historyDateFilter}
                  onChange={(e) => {
                    setHistoryDateFilter(e.target.value);
                    setShowAllHistoryDates(false);
                  }}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-medium text-slate-800"
                  aria-label="Filter recent grocery lists by date"
                />
                <button
                  type="button"
                  onClick={() => {
                    setHistoryDateFilter(todayManila);
                    setShowAllHistoryDates(false);
                  }}
                  className={`rounded-xl px-3 py-2 text-xs font-semibold ${
                    !showAllHistoryDates && historyDateFilter === todayManila
                      ? 'bg-slate-900 text-white'
                      : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => setShowAllHistoryDates(true)}
                  className={`rounded-xl px-3 py-2 text-xs font-semibold ${
                    showAllHistoryDates
                      ? 'bg-slate-900 text-white'
                      : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  All Dates
                </button>
              </div>
            </div>

            {historyInvoices.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
                <History className="mx-auto h-8 w-8 text-slate-300" />
                <p className="mt-2 text-sm font-medium text-slate-700">
                  No saved grocery invoices{' '}
                  {showAllHistoryDates ? 'yet.' : `for ${historyDateFilter}.`}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Go to <strong>Active List</strong> and click <strong>Make PDF Invoice</strong> or{' '}
                  <strong>Copy Text Invoice</strong> at the bottom of the table to save one.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {historyInvoices.map((inv) => (
                  <article
                    key={inv.id}
                    className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/80 px-4 py-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-slate-900">
                            {inv.invoiceDate}
                          </span>
                          <span className="rounded-md bg-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                            {inv.outputType === 'PDF' ? 'PDF Invoice' : 'Copied Text'}
                          </span>
                          <span className="text-xs text-slate-500">
                            {formatManilaDateTime(inv.createdAt)}
                          </span>
                        </div>
                        {inv.preparedByName && (
                          <p className="mt-0.5 text-xs text-slate-500">
                            Prepared by: {inv.preparedByName} · {inv.itemCount} item
                            {inv.itemCount === 1 ? '' : 's'}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setViewingSavedInvoice(inv)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                        >
                          <ReceiptText className="h-3.5 w-3.5" />
                          Open / Re-print PDF
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteInvoiceTarget(inv)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-700"
                          aria-label="Delete saved invoice"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    <ul className="divide-y divide-slate-100 px-4 py-2">
                      {inv.items.map((item, idx) => (
                        <li
                          key={`${inv.id}-${idx}`}
                          className="flex items-center justify-between gap-2 py-2 text-xs"
                        >
                          <div className="min-w-0">
                            <span className="font-semibold text-slate-800">
                              {idx + 1}. {item.name}
                            </span>
                            {item.isAlwaysInList && (
                              <span className="ml-2 rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-800">
                                ★ Always
                              </span>
                            )}
                            {item.notes && (
                              <span className="ml-2 text-slate-500">({item.notes})</span>
                            )}
                          </div>
                          <span className="shrink-0 font-bold tabular-nums text-slate-900">
                            {formatPHP(item.budgetAmount)}
                          </span>
                        </li>
                      ))}
                    </ul>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50 px-4 py-2.5 text-xs">
                      <span className="text-slate-600">
                        Ingredients: <strong>{formatPHP(inv.ingredientsSubtotal)}</strong> · Fare:{' '}
                        <strong>{formatPHP(inv.fareAmount)}</strong>
                      </span>
                      <span className="text-sm font-bold text-slate-900 tabular-nums">
                        Total: {formatPHP(inv.totalBudget)}
                      </span>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Quick-Add Always Staple Modal */}
        <ActionModal
          open={Boolean(quickAddStaple)}
          title={quickAddStaple ? `Add "${quickAddStaple}" to Always List` : ''}
          description="Enter your usual Balintawak budget for this staple. It will stay in your list automatically after PDF/copy."
          confirmLabel="Add to Always List"
          fields={[
            {
              name: 'budgetAmount',
              label: 'Budget (₱)',
              type: 'number',
              placeholder: 'e.g., 200',
              min: '0',
              step: '0.01',
              required: true,
            },
          ]}
          onCancel={() => setQuickAddStaple(null)}
          onConfirm={handleQuickAddStapleConfirm}
        />

        {/* Add Custom Always Item Modal */}
        <ActionModal
          open={addAlwaysModalOpen}
          title="Add Always-in-List Item"
          description="This item will stay in your Balintawak list automatically after you make a PDF invoice or copy text."
          confirmLabel="Save Always Item"
          fields={[
            {
              name: 'name',
              label: 'Ingredient Name',
              type: 'text',
              placeholder: 'e.g., Lumpia Wrapper, Cooking Oil',
              required: true,
            },
            {
              name: 'budgetAmount',
              label: 'Budget (₱)',
              type: 'number',
              placeholder: 'e.g., 250',
              min: '0',
              step: '0.01',
              required: true,
            },
            {
              name: 'notes',
              label: 'Note (Optional)',
              type: 'text',
              placeholder: 'e.g., Big pack',
            },
          ]}
          onCancel={() => setAddAlwaysModalOpen(false)}
          onConfirm={handleAddAlwaysModalConfirm}
        />

        {/* Edit Item Modal */}
        <ActionModal
          open={Boolean(editTarget)}
          title={editTarget ? `Edit — ${editTarget.name}` : ''}
          description="Update the ingredient name, budget, or note."
          confirmLabel="Save Changes"
          fields={
            editTarget
              ? [
                  {
                    name: 'name',
                    label: 'Ingredient Name',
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
                    label: 'Note (Optional)',
                    type: 'text',
                    defaultValue: editTarget.notes ?? '',
                  },
                ]
              : []
          }
          onCancel={() => setEditTarget(null)}
          onConfirm={handleEditConfirm}
        />

        {/* Delete Active Item Confirmation Modal */}
        <ActionModal
          open={Boolean(deleteTarget)}
          title="Remove Ingredient?"
          description={
            deleteTarget
              ? `Remove "${deleteTarget.name}" (${formatPHP(deleteTarget.budgetAmount)}) from your Balintawak grocery list?`
              : ''
          }
          confirmLabel="Remove"
          danger
          onCancel={() => setDeleteTarget(null)}
          onConfirm={handleDeleteConfirm}
        />

        {/* Delete Saved Invoice Confirmation Modal */}
        <ActionModal
          open={Boolean(deleteInvoiceTarget)}
          title="Delete Saved Grocery Invoice?"
          description={
            deleteInvoiceTarget
              ? `Delete the saved invoice from ${deleteInvoiceTarget.invoiceDate} (${formatPHP(deleteInvoiceTarget.totalBudget)})?`
              : ''
          }
          confirmLabel="Delete Invoice"
          danger
          onCancel={() => setDeleteInvoiceTarget(null)}
          onConfirm={handleDeleteInvoiceConfirm}
        />

        {/* Clear Bought Confirmation Modal */}
        <ActionModal
          open={confirmClearBought}
          title="Clear All Bought Items?"
          description={`This will remove all ${budgetStats.boughtCount} checked item(s) from the list. Unchecked items will stay.`}
          confirmLabel="Clear Bought"
          danger
          onCancel={() => setConfirmClearBought(false)}
          onConfirm={handleClearBought}
        />
      </div>

      {/* Active List Printable & Shareable Invoice Modal */}
      <GroceryReceiptModal
        open={receiptOpen}
        items={items}
        fareAmount={fareAmount}
        preparedBy={user?.fullName}
        cashPoolBalance={cashPoolBalance}
        onClose={() => setReceiptOpen(false)}
        onCompleteTrip={handleCompleteTrip}
      />

      {/* Saved History Invoice Re-print Modal (read-only, does not clear active list) */}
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
