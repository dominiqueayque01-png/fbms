import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Camera, Check, Pencil, Plus, RotateCcw, Search, Star, Trash2, X } from 'lucide-react';
import { ActionModal } from '../../components/ActionModal';
import { ApiError, apiRequest } from '../../lib/api-client';
import { compressDishPhoto, DISH_PHOTO_PRESETS, getDishImageUrl } from '../../lib/dish-images';
import { formatPHP } from '../../lib/format';
import { MenuAvailabilityPeriod, MenuCategory, MenuItem } from '../../types/domain';

type ServingPreset = 'MEAT_VIAND' | 'GULAY_STD' | 'BREAKFAST_STD' | 'CUSTOM';

export function KarinderyaMenuPage() {
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [filterView, setFilterView] = useState<'ALL' | 'TODAY' | 'OFF'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);

  // Quick photo upload per dish
  const photoFileInputRef = useRef<HTMLInputElement>(null);
  const [uploadingPhotoForId, setUploadingPhotoForId] = useState<string | null>(null);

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
  const [editImageUrl, setEditImageUrl] = useState<string>('');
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
  const [newImageUrl, setNewImageUrl] = useState<string>('');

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
        setError(err instanceof Error ? err.message : 'Failed to load dishes.');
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
    setNotice(null);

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
          imageUrl: newImageUrl || undefined,
        },
      });
      setName('');
      setIsEverydayNew(false);
      setNewImageUrl('');
      setShowAddForm(false);
      setNotice('Dish added');
      await loadMenu(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to add dish.');
    }
  };

  const handleToggleToday = async (item: MenuItem) => {
    setError(null);
    const nextAvailableToday = !item.isAvailableToday;
    setItems((prev) =>
      prev.map((i) =>
        i.id === item.id ? { ...i, isAvailableToday: nextAvailableToday } : i,
      ),
    );
    try {
      await apiRequest(`/menu/items/${item.id}`, {
        method: 'PATCH',
        body: { availableToday: nextAvailableToday },
      });
    } catch (err) {
      setItems((prev) =>
        prev.map((i) =>
          i.id === item.id ? { ...i, isAvailableToday: !nextAvailableToday } : i,
        ),
      );
      setError(err instanceof ApiError ? err.message : 'Update failed.');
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
    try {
      await apiRequest(`/menu/items/${item.id}`, {
        method: 'PATCH',
        body: { isEverydayItem: nextEveryday },
      });
    } catch (err) {
      await loadMenu(true);
      setError(err instanceof ApiError ? err.message : 'Update failed.');
    }
  };

  const triggerPhotoUpload = (dishId: string) => {
    setUploadingPhotoForId(dishId);
    photoFileInputRef.current?.click();
  };

  const handlePhotoFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !uploadingPhotoForId) return;

    const targetId = uploadingPhotoForId;
    setUploadingPhotoForId(null);
    setError(null);

    try {
      const dataUrl = await compressDishPhoto(file);
      if (targetId === '__NEW__') {
        setNewImageUrl(dataUrl);
        return;
      }
      if (targetId === '__EDIT__') {
        setEditImageUrl(dataUrl);
        return;
      }

      // Optimistic update on existing dish card
      setItems((prev) => prev.map((i) => (i.id === targetId ? { ...i, imageUrl: dataUrl } : i)));
      await apiRequest(`/menu/items/${targetId}`, {
        method: 'PATCH',
        body: { imageUrl: dataUrl },
      });
      setNotice('Photo saved');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save photo.');
      await loadMenu(true);
    }
  };

  const handleConfirmClearAll = async () => {
    setError(null);
    const previous = items;
    setItems((prev) => prev.map((i) => ({ ...i, isAvailableToday: Boolean(i.isEverydayItem) })));
    setClearAllConfirmOpen(false);
    try {
      await apiRequest('/menu/items/availability/reset', {
        method: 'PATCH',
        body: { isActive: false },
      });
      setNotice("Today's menu cleared");
    } catch (err) {
      setItems(previous);
      setError(err instanceof ApiError ? err.message : 'Clear failed.');
    }
  };

  const openEditItem = (item: MenuItem) => {
    setEditItemTarget(item);
    setEditName(item.name);
    setEditCategoryId(item.category?.id ?? categories[0]?.id ?? '');
    setEditPeriod(item.availabilityPeriod);
    setEditImageUrl(item.imageUrl ?? '');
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
          imageUrl: editImageUrl || null,
        },
      });
      setEditItemTarget(null);
      setNotice('Dish updated');
      await loadMenu(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Update failed.');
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
      setNotice('Price updated');
      setPriceTarget(null);
      await loadMenu(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Price update failed.');
      setPriceTarget(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    const previous = items;
    setError(null);
    setItems((prev) => prev.filter((i) => i.id !== target.id));
    setDeleteTarget(null);
    try {
      await apiRequest(`/menu/items/${target.id}`, { method: 'DELETE' });
    } catch (err) {
      setItems(previous);
      setError(err instanceof ApiError ? err.message : 'Delete failed.');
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

  return (
    <div className="space-y-6">
      {/* Hidden reusable photo input (supports phone camera + gallery) */}
      <input
        ref={photoFileInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => void handlePhotoFileSelected(e)}
        className="hidden"
      />

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold tracking-tight text-ink">Dishes</h1>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setClearAllConfirmOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line-strong bg-white px-3 py-2 text-xs font-medium text-ink hover:bg-surface-subtle"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Day
          </button>
          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-ink px-3.5 py-2 text-xs font-semibold text-white hover:bg-ink/90"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Dish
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

      {/* Collapsible Add Dish Form */}
      {showAddForm && (
        <form
          onSubmit={handleAddItem}
          className="space-y-4 rounded-xl border border-line bg-surface-subtle p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-ink">New Dish</h2>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ['MEAT_VIAND', 'Meat ₱70'],
                  ['GULAY_STD', 'Gulay ₱50/30'],
                  ['BREAKFAST_STD', 'Breakfast ₱25/15'],
                  ['CUSTOM', 'Custom'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => applyPreset(key)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors duration-150 ${
                    preset === key
                      ? 'bg-ink text-white'
                      : 'border border-line bg-white text-ink-muted hover:text-ink'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-12">
            <div className="sm:col-span-5">
              <label className="block text-xs font-medium text-ink-muted">Name</label>
              <input
                type="text"
                required
                placeholder="Adobo, Sinigang, Pinakbet"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-line-strong bg-white px-3 py-2 text-sm text-ink focus:border-ink focus:outline-none"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="block text-xs font-medium text-ink-muted">Category</label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-line-strong bg-white px-3 py-2 text-sm text-ink focus:border-ink focus:outline-none"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-ink-muted">Time</label>
              <select
                value={period}
                onChange={(e) => setPeriod(e.target.value as MenuAvailabilityPeriod)}
                className="mt-1 w-full rounded-lg border border-line-strong bg-white px-3 py-2 text-sm text-ink focus:border-ink focus:outline-none"
              >
                <option value="BREAKFAST">Breakfast</option>
                <option value="LUNCH">Lunch</option>
                <option value="ALL_DAY">All Day</option>
              </select>
            </div>

            <div className="flex items-end sm:col-span-2">
              <button
                type="button"
                onClick={() => triggerPhotoUpload('__NEW__')}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-line-strong bg-white px-3 py-2 text-xs font-medium text-ink hover:bg-surface-muted"
              >
                <Camera className="h-3.5 w-3.5" />
                {newImageUrl ? 'Photo set' : 'Photo'}
              </button>
            </div>
          </div>

          {preset === 'CUSTOM' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-ink-muted">Serving</label>
                <input
                  type="text"
                  required
                  value={customServingName}
                  onChange={(e) => setCustomServingName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-line-strong bg-white px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-ink-muted">Price (₱)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={customPrice}
                  onChange={(e) => setCustomPrice(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-line-strong bg-white px-3 py-2 text-sm"
                />
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-ink">
              <input
                type="checkbox"
                checked={isEverydayNew}
                onChange={(e) => setIsEverydayNew(e.target.checked)}
                className="h-4 w-4 rounded border-line-strong"
              />
              Everyday staple
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="rounded-lg border border-line-strong bg-white px-3.5 py-2 text-xs font-medium text-ink hover:bg-surface-muted"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-karinderya-600 px-4 py-2 text-xs font-semibold text-white hover:bg-karinderya-700"
              >
                Save Dish
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Filter & Search Bar */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex rounded-lg border border-line bg-surface-subtle p-0.5">
          {(
            [
              ['ALL', `All (${items.length})`],
              ['TODAY', `Today (${todayCount})`],
              ['OFF', `Off (${items.length - todayCount})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilterView(key)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors duration-150 ${
                filterView === key
                  ? 'bg-white text-ink shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="relative sm:w-56">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-ink-subtle" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search dishes"
            className="w-full rounded-lg border border-line bg-white py-2 pl-9 pr-3 text-xs text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none"
          />
        </div>
      </div>

      {/* Dish Photo Grid */}
      {loading ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
            <div key={n} className="h-56 animate-pulse rounded-xl bg-surface-subtle" />
          ))}
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-xl border border-line bg-surface-subtle p-8 text-center text-sm text-ink-muted">
          No dishes found
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {filteredItems.map((item) => {
            const onToday = Boolean(item.isAvailableToday);
            const isEveryday = Boolean(item.isEverydayItem);
            const photoSrc = getDishImageUrl(item);

            return (
              <div
                key={item.id}
                className={`overflow-hidden rounded-xl border bg-white transition-colors duration-150 ${
                  onToday ? 'border-line-strong' : 'border-line opacity-80'
                }`}
              >
                {/* Dish Photo */}
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-surface-subtle">
                  <img
                    src={photoSrc}
                    alt={item.name}
                    loading="lazy"
                    className={`h-full w-full object-cover ${!onToday ? 'grayscale-[35%]' : ''}`}
                  />
                  <button
                    type="button"
                    onClick={() => triggerPhotoUpload(item.id)}
                    aria-label={`Change photo for ${item.name}`}
                    title="Upload photo"
                    className="absolute right-2 top-2 rounded-full bg-white/90 p-1.5 text-ink shadow-sm backdrop-blur-sm hover:bg-white"
                  >
                    <Camera className="h-3.5 w-3.5" />
                  </button>
                  {isEveryday && (
                    <span className="absolute left-2 top-2 rounded-md bg-ink/85 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                      Everyday
                    </span>
                  )}
                </div>

                {/* Dish Info & Controls */}
                <div className="space-y-2.5 p-3">
                  <div>
                    <h3 className="truncate text-sm font-semibold text-ink">{item.name}</h3>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {item.servings
                        .filter((s) => s.isActive)
                        .map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() =>
                              setPriceTarget({
                                servingId: s.id,
                                label: `${item.name} (${s.servingName})`,
                                currentPrice: s.currentPrice,
                              })
                            }
                            title="Edit price"
                            className="rounded bg-surface-subtle px-1.5 py-0.5 text-xs font-semibold text-ink tabular-nums hover:bg-surface-muted"
                          >
                            {formatPHP(s.currentPrice)}
                          </button>
                        ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-1 border-t border-line pt-2">
                    <button
                      type="button"
                      onClick={() => void handleToggleToday(item)}
                      disabled={isEveryday}
                      className={`flex-1 rounded-md px-2 py-1.5 text-xs font-semibold transition-colors duration-150 ${
                        onToday
                          ? 'bg-ink text-white hover:bg-ink/90'
                          : 'border border-line-strong bg-white text-ink-muted hover:text-ink'
                      } ${isEveryday ? 'cursor-default opacity-80' : ''}`}
                    >
                      {onToday ? 'Today' : 'Add'}
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleToggleEveryday(item)}
                      aria-label={isEveryday ? 'Remove everyday' : 'Pin everyday'}
                      title={isEveryday ? 'Everyday staple' : 'Pin every day'}
                      className={`rounded-md p-1.5 transition-colors duration-150 ${
                        isEveryday
                          ? 'bg-karinderya-50 text-karinderya-600'
                          : 'text-ink-subtle hover:bg-surface-subtle hover:text-ink'
                      }`}
                    >
                      <Star className={`h-3.5 w-3.5 ${isEveryday ? 'fill-current' : ''}`} />
                    </button>

                    <button
                      type="button"
                      onClick={() => openEditItem(item)}
                      aria-label={`Edit ${item.name}`}
                      className="rounded-md p-1.5 text-ink-subtle hover:bg-surface-subtle hover:text-ink"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setDeleteTarget(item)}
                      aria-label={`Delete ${item.name}`}
                      className="rounded-md p-1.5 text-ink-subtle hover:bg-rose-50 hover:text-rose-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Edit Dish Modal (with photo presets + upload) */}
      {editItemTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-line bg-white shadow-[0_12px_32px_rgba(0,0,0,0.12)]">
            <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
              <h3 className="text-base font-semibold text-ink">Edit Dish</h3>
              <button
                type="button"
                onClick={() => setEditItemTarget(null)}
                className="rounded-lg p-1 text-ink-muted hover:bg-surface-subtle hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEditItem} className="space-y-4 px-5 py-4">
              <div>
                <label className="block text-xs font-medium text-ink">Name</label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-line-strong px-3 py-2 text-sm text-ink focus:border-ink focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-ink">Category</label>
                  <select
                    value={editCategoryId}
                    onChange={(e) => setEditCategoryId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-line-strong px-3 py-2 text-sm text-ink"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-ink">Time</label>
                  <select
                    value={editPeriod}
                    onChange={(e) => setEditPeriod(e.target.value as MenuAvailabilityPeriod)}
                    className="mt-1 w-full rounded-lg border border-line-strong px-3 py-2 text-sm text-ink"
                  >
                    <option value="BREAKFAST">Breakfast</option>
                    <option value="LUNCH">Lunch</option>
                    <option value="ALL_DAY">All Day</option>
                  </select>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-medium text-ink">Photo</label>
                  <button
                    type="button"
                    onClick={() => triggerPhotoUpload('__EDIT__')}
                    className="inline-flex items-center gap-1 text-xs font-medium text-karinderya-600 hover:underline"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    Upload photo
                  </button>
                </div>
                <div className="mt-2 grid grid-cols-4 gap-1.5">
                  {DISH_PHOTO_PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setEditImageUrl(p.url)}
                      className={`overflow-hidden rounded-lg border-2 ${
                        editImageUrl === p.url ? 'border-ink' : 'border-transparent'
                      }`}
                      title={p.label}
                    >
                      <img src={p.url} alt={p.label} className="aspect-[4/3] w-full object-cover" />
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditItemTarget(null)}
                  className="rounded-lg border border-line-strong px-3.5 py-2 text-sm font-medium text-ink hover:bg-surface-subtle"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-ink px-4 py-2 text-sm font-semibold text-white hover:bg-ink/90"
                >
                  Save
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ActionModal
        open={Boolean(priceTarget)}
        title={priceTarget ? priceTarget.label : 'Price'}
        confirmLabel="Save"
        fields={
          priceTarget
            ? [
                {
                  name: 'newPrice',
                  label: 'Price (₱)',
                  type: 'number',
                  defaultValue: priceTarget.currentPrice,
                  min: '0',
                  step: '0.01',
                  required: true,
                },
              ]
            : []
        }
        onCancel={() => setPriceTarget(null)}
        onConfirm={handleConfirmUpdatePrice}
      />

      <ActionModal
        open={Boolean(deleteTarget)}
        title="Delete Dish"
        description={deleteTarget ? `Delete "${deleteTarget.name}"?` : ''}
        confirmLabel="Delete"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />

      <ActionModal
        open={clearAllConfirmOpen}
        title="Reset Today's Menu"
        description="Removes rotating dishes from today. Everyday staples stay."
        confirmLabel="Reset"
        danger
        onCancel={() => setClearAllConfirmOpen(false)}
        onConfirm={handleConfirmClearAll}
      />
    </div>
  );
}
