import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { PlusCircle, Pencil, Trash2, CheckCircle2, RotateCcw, Star } from 'lucide-react';
import { ActionModal } from '../../components/ActionModal';
import { ApiError, apiRequest } from '../../lib/api-client';
import { formatPHP } from '../../lib/format';
import { MenuAvailabilityPeriod, MenuCategory, MenuItem } from '../../types/domain';

type ServingPreset = 'BREAKFAST_STD' | 'GULAY_STD' | 'MEAT_VIAND' | 'CUSTOM';

export function KarinderyaMenuPage() {
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [filterView, setFilterView] = useState<'ALL' | 'TODAY' | 'UNAVAILABLE'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Modals
  const [priceTarget, setPriceTarget] = useState<{
    servingId: string;
    label: string;
    currentPrice: string;
  } | null>(null);
  const [editItemTarget, setEditItemTarget] = useState<MenuItem | null>(null);
  const [editName, setEditName] = useState('');
  const [editCategoryId, setEditCategoryId] = useState('');
  const [editPeriod, setEditPeriod] = useState<MenuAvailabilityPeriod>('LUNCH');
  const [deleteTarget, setDeleteTarget] = useState<MenuItem | null>(null);
  const [clearAllConfirmOpen, setClearAllConfirmOpen] = useState(false);

  // Add dish form
  const [categoryId, setCategoryId] = useState('');
  const [name, setName] = useState('');
  const [period, setPeriod] = useState<MenuAvailabilityPeriod>('LUNCH');
  const [preset, setPreset] = useState<ServingPreset>('MEAT_VIAND');
  const [customServingName, setCustomServingName] = useState('One order');
  const [customPrice, setCustomPrice] = useState('70');
  const [isEverydayNew, setIsEverydayNew] = useState(false);

  const loadMenu = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const [cats, menuList] = await Promise.all([
          apiRequest<MenuCategory[]>('/menu/categories'),
          apiRequest<MenuItem[]>('/menu/items?includeInactive=true'),
        ]);
        setCategories(cats);
        setItems(menuList);
        if (cats.length > 0 && !categoryId) {
          setCategoryId(cats[0].id);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load menu.');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [categoryId],
  );

  useEffect(() => {
    void loadMenu();
  }, [loadMenu]);

  const applyPreset = (nextPreset: ServingPreset) => {
    setPreset(nextPreset);
    if (nextPreset === 'BREAKFAST_STD') {
      setPeriod('BREAKFAST');
      const cat = categories.find((c) => c.name.toLowerCase().includes('breakfast'));
      if (cat) setCategoryId(cat.id);
    } else if (nextPreset === 'GULAY_STD') {
      setPeriod('LUNCH');
      const cat = categories.find((c) => c.name.toLowerCase().includes('gulay'));
      if (cat) setCategoryId(cat.id);
    } else if (nextPreset === 'MEAT_VIAND') {
      setPeriod('LUNCH');
      const cat = categories.find((c) => c.name.toLowerCase().includes('meat'));
      if (cat) setCategoryId(cat.id);
    }
  };

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    const servings =
      preset === 'BREAKFAST_STD'
        ? [
            { servingName: 'Regular / one order', price: 25, sortOrder: 1 },
            { servingName: 'Half order', price: 15, sortOrder: 2 },
          ]
        : preset === 'GULAY_STD'
          ? [
              { servingName: 'Regular / one order', price: 50, sortOrder: 1 },
              { servingName: 'Half order', price: 30, sortOrder: 2 },
            ]
          : preset === 'MEAT_VIAND'
            ? [{ servingName: 'One order', price: 70, sortOrder: 1 }]
            : [{ servingName: customServingName.trim(), price: Number(customPrice), sortOrder: 1 }];

    try {
      await apiRequest('/menu/items', {
        method: 'POST',
        body: {
          categoryId,
          name: name.trim(),
          availabilityPeriod: period,
          servings,
          isEverydayItem: isEverydayNew,
        },
      });
      setName('');
      setIsEverydayNew(false);
      setSuccessMsg(
        isEverydayNew
          ? 'Dish added as an Everyday Staple (displays automatically every day).'
          : 'Dish added and enabled on Today’s Menu.',
      );
      await loadMenu(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to add menu item.');
    }
  };

  const handleToggleToday = async (item: MenuItem) => {
    setError(null);
    const nextAvailableToday = !item.isAvailableToday;
    // Optimistic instant update (no flicker, no scroll jump)
    setItems((prev) =>
      prev.map((i) =>
        i.id === item.id ? { ...i, isAvailableToday: nextAvailableToday } : i,
      ),
    );
    setSuccessMsg(
      nextAvailableToday
        ? `"${item.name}" added to Today's Menu.`
        : `"${item.name}" removed from Today's Menu.`,
    );
    try {
      await apiRequest(`/menu/items/${item.id}`, {
        method: 'PATCH',
        body: { availableToday: nextAvailableToday },
      });
    } catch (err) {
      // Revert on failure
      setItems((prev) =>
        prev.map((i) =>
          i.id === item.id ? { ...i, isAvailableToday: !nextAvailableToday } : i,
        ),
      );
      setSuccessMsg(null);
      setError(err instanceof ApiError ? err.message : 'Failed to update availability.');
    }
  };

  const handleToggleEveryday = async (item: MenuItem) => {
    setError(null);
    const nextEveryday = !item.isEverydayItem;
    setItems((prev) =>
      prev.map((i) =>
        i.id === item.id
          ? {
              ...i,
              isEverydayItem: nextEveryday,
              isAvailableToday: nextEveryday ? true : Boolean(i.availableForDate),
            }
          : i,
      ),
    );
    setSuccessMsg(
      nextEveryday
        ? `"${item.name}" pinned as an Everyday Staple (shows every day automatically).`
        : `"${item.name}" changed to a rotating daily dish.`,
    );
    try {
      await apiRequest(`/menu/items/${item.id}`, {
        method: 'PATCH',
        body: { isEverydayItem: nextEveryday },
      });
    } catch (err) {
      await loadMenu(true);
      setSuccessMsg(null);
      setError(err instanceof ApiError ? err.message : 'Failed to update everyday setting.');
    }
  };

  const handleConfirmClearAll = async () => {
    setError(null);
    const previous = items;
    setItems((prev) =>
      prev.map((i) => ({ ...i, isAvailableToday: Boolean(i.isEverydayItem) })),
    );
    setClearAllConfirmOpen(false);
    try {
      await apiRequest('/menu/items/availability/reset', {
        method: 'PATCH',
        body: { isActive: false },
      });
      setSuccessMsg("Cleared Today's Menu. Tap + Add to Today's Menu on the dishes you cooked.");
    } catch (err) {
      setItems(previous);
      setError(err instanceof ApiError ? err.message : "Failed to clear today's menu.");
    }
  };

  const openEditItem = (item: MenuItem) => {
    setEditItemTarget(item);
    setEditName(item.name);
    setEditCategoryId(item.category?.id ?? categories[0]?.id ?? '');
    setEditPeriod(item.availabilityPeriod);
  };

  const handleSaveEditItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editItemTarget) return;
    setError(null);
    try {
      await apiRequest(`/menu/items/${editItemTarget.id}`, {
        method: 'PATCH',
        body: {
          name: editName.trim(),
          categoryId: editCategoryId,
          availabilityPeriod: editPeriod,
        },
      });
      setEditItemTarget(null);
      setSuccessMsg('Dish details updated.');
      await loadMenu(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update dish.');
    }
  };

  const handleConfirmUpdatePrice = async (values: Record<string, string>) => {
    if (!priceTarget) return;
    const newPrice = Number(values.newPrice);
    if (!Number.isFinite(newPrice) || newPrice < 0) return;

    setError(null);
    try {
      await apiRequest(`/menu/servings/${priceTarget.servingId}/price`, {
        method: 'PATCH',
        body: { newPrice, reason: values.reason?.trim() || undefined },
      });
      setSuccessMsg('Price updated. Historical sale snapshots remain unchanged.');
      setPriceTarget(null);
      await loadMenu(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update price.');
      setPriceTarget(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    const previous = items;
    setError(null);
    // Optimistically remove immediately (no flicker, preserves scroll position)
    setItems((prev) => prev.filter((i) => i.id !== target.id));
    setDeleteTarget(null);
    try {
      await apiRequest(`/menu/items/${target.id}`, { method: 'DELETE' });
      setSuccessMsg(`Deleted "${target.name}" from menu (past sales remain intact).`);
    } catch (err) {
      setItems(previous);
      setError(err instanceof ApiError ? err.message : 'Failed to delete dish.');
    }
  };

  const todayCount = useMemo(() => items.filter((i) => i.isAvailableToday).length, [items]);
  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((i) => {
      const viewMatch =
        filterView === 'ALL' ||
        (filterView === 'TODAY' ? Boolean(i.isAvailableToday) : !i.isAvailableToday);
      const searchMatch =
        !q || i.name.toLowerCase().includes(q) || (i.category?.name.toLowerCase().includes(q) ?? false);
      return viewMatch && searchMatch;
    });
  }, [items, filterView, searchQuery]);

  const todayDisplay = new Intl.DateTimeFormat('en-PH', {
    timeZone: 'Asia/Manila',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date());

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            Master Ulam List &amp; Today&apos;s Menu ({todayDisplay})
          </h2>
          <p className="text-sm text-slate-600">
            All your saved ulam stay listed here. <strong>Today&apos;s Menu resets automatically every day</strong>—tap{' '}
            <strong>Add to Today&apos;s Menu</strong> each morning for the dishes you cooked.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setClearAllConfirmOpen(true)}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Clear All for New Day
        </button>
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

      {/* Add Dish Form */}
      <form
        onSubmit={handleAddItem}
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900">Add New Karinderya Dish</h3>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['MEAT_VIAND', 'Meat Viand (₱70)'],
                ['GULAY_STD', 'Gulay (₱50 / ₱30)'],
                ['BREAKFAST_STD', 'Breakfast (₱25 / ₱15)'],
                ['CUSTOM', 'Custom Price'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => applyPreset(key)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                  preset === key
                    ? 'bg-karinderya-600 text-white'
                    : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700">Dish Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Pork Adobo, Pinakbet"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Category</label>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Operating Period</label>
            <select
              value={period}
              onChange={(e) => setPeriod(e.target.value as MenuAvailabilityPeriod)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="BREAKFAST">Breakfast / Almusal</option>
              <option value="LUNCH">Lunch / Tanghalian</option>
              <option value="ALL_DAY">All Day</option>
            </select>
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
            >
              <PlusCircle className="h-4 w-4" />
              Add Dish
            </button>
          </div>
        </div>

        {preset === 'CUSTOM' && (
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Serving Name</label>
              <input
                type="text"
                required
                value={customServingName}
                onChange={(e) => setCustomServingName(e.target.value)}
                placeholder="e.g., Per piece, 16 oz cup"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Fixed Price (₱)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={customPrice}
                onChange={(e) => setCustomPrice(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
        )}
        <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
          <input
            type="checkbox"
            checked={isEverydayNew}
            onChange={(e) => setIsEverydayNew(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300"
          />
          Display every day automatically (e.g., Palamig, Lumpiang Shanghai, Rice)
        </label>
      </form>

      {/* Filter Tabs & Search */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          {(
            [
              ['ALL', `Master List (${items.length})`],
              ['TODAY', `Today's Menu (${todayCount})`],
              ['UNAVAILABLE', `Not on Today's Menu (${items.length - todayCount})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilterView(key)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                filterView === key
                  ? 'bg-karinderya-600 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search master ulam list…"
          className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm sm:w-64"
        />
      </div>

      {/* Dishes Grid */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {loading ? (
          <p className="text-sm text-slate-500">Loading menu…</p>
        ) : filteredItems.length === 0 ? (
          <p className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500 sm:col-span-2 lg:col-span-3">
            No dishes in this view.
          </p>
        ) : (
          filteredItems.map((item) => (
            <div
              key={item.id}
              className={`rounded-2xl border p-4 shadow-sm transition-colors ${
                item.isAvailableToday
                  ? 'border-emerald-200 bg-white'
                  : 'border-slate-200 bg-slate-50/80 opacity-85'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-medium text-slate-400">
                    {item.category?.name} · {item.availabilityPeriod}
                  </p>
                  <h3 className="text-base font-bold text-slate-900">{item.name}</h3>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => openEditItem(item)}
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                    title="Edit dish"
                    aria-label={`Edit ${item.name}`}
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(item)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    title="Delete dish"
                    aria-label={`Delete ${item.name}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Today's Menu & Everyday Toggle */}
              <div className="mt-3 flex gap-2">
                {item.isEverydayItem ? (
                  <div className="flex flex-1 items-center gap-1.5 rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 ring-1 ring-amber-500/30">
                    <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
                    <span>Shown Every Day</span>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleToggleToday(item)}
                    className={`flex flex-1 items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
                      item.isAvailableToday
                        ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-600/20 hover:bg-emerald-100'
                        : 'bg-slate-200/70 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    <span>
                      {item.isAvailableToday ? "✓ Today's Menu" : 'Not Today'}
                    </span>
                    <span className="underline">
                      {item.isAvailableToday ? 'Remove' : '+ Add Today'}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => void handleToggleEveryday(item)}
                  title={
                    item.isEverydayItem
                      ? 'Unpin from Every Day display'
                      : 'Pin to display Every Day automatically'
                  }
                  className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-2 text-xs font-semibold transition-colors ${
                    item.isEverydayItem
                      ? 'bg-amber-500 text-white hover:bg-amber-600'
                      : 'border border-slate-300 bg-white text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Star className={`h-3.5 w-3.5 ${item.isEverydayItem ? 'fill-white' : ''}`} />
                  <span>{item.isEverydayItem ? 'Everyday' : 'Every Day?'}</span>
                </button>
              </div>

              <ul className="mt-3 space-y-2">
                {item.servings.map((s) => (
                  <li
                    key={s.id}
                    className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-sm"
                  >
                    <span>{s.servingName}</span>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-900">
                        {formatPHP(s.currentPrice)}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setPriceTarget({
                            servingId: s.id,
                            label: `${item.name} — ${s.servingName}`,
                            currentPrice: s.currentPrice,
                          })
                        }
                        className="rounded-lg border border-slate-300 bg-white px-2 py-0.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        Price
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))
        )}
      </div>

      {/* Edit Dish Modal */}
      {editItemTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl ring-1 ring-slate-200">
            <h3 className="text-base font-bold text-slate-900">Edit Dish Details</h3>
            <form onSubmit={handleSaveEditItem} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Dish Name</label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Category</label>
                <select
                  value={editCategoryId}
                  onChange={(e) => setEditCategoryId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Operating Period
                </label>
                <select
                  value={editPeriod}
                  onChange={(e) => setEditPeriod(e.target.value as MenuAvailabilityPeriod)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="BREAKFAST">Breakfast / Almusal</option>
                  <option value="LUNCH">Lunch / Tanghalian</option>
                  <option value="ALL_DAY">All Day</option>
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditItemTarget(null)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Update Price Modal */}
      <ActionModal
        open={Boolean(priceTarget)}
        title={priceTarget ? `Update Price — ${priceTarget.label}` : ''}
        description="Historical sale records keep their original charged price."
        confirmLabel="Save New Price"
        fields={
          priceTarget
            ? [
                {
                  name: 'newPrice',
                  label: 'New Fixed Price (₱)',
                  type: 'number',
                  defaultValue: priceTarget.currentPrice,
                  min: '0',
                  step: '0.01',
                  required: true,
                },
                {
                  name: 'reason',
                  label: 'Reason (optional)',
                  type: 'text',
                  placeholder: 'e.g., Ingredient cost change',
                },
              ]
            : []
        }
        onCancel={() => setPriceTarget(null)}
        onConfirm={handleConfirmUpdatePrice}
      />

      {/* Delete Dish Modal */}
      <ActionModal
        open={Boolean(deleteTarget)}
        title={deleteTarget ? `Delete "${deleteTarget.name}"?` : ''}
        description="This removes the dish from your Karinderya menu. Past sales records remain untouched."
        confirmLabel="Delete Dish"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />

      {/* Clear All for New Day Modal */}
      <ActionModal
        open={clearAllConfirmOpen}
        title="Clear Today's Menu for a New Day?"
        description="This marks all dishes as Unavailable Today so you can quickly turn ON only the dishes you cooked today."
        confirmLabel="Clear All"
        onCancel={() => setClearAllConfirmOpen(false)}
        onConfirm={handleConfirmClearAll}
      />
    </div>
  );
}
