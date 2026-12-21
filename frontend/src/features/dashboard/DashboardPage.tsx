import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import { apiRequest } from '../../lib/api-client';
import { formatPHP } from '../../lib/format';
import { useAuth } from '../auth/AuthContext';

interface DashboardData {
  startDate: string;
  endDate: string;
  sales: {
    byBusinessUnit: Array<{
      businessUnitCode: string;
      itemizedSalesRevenue: string;
      dailySummarySalesRevenue: string;
      totalSalesRevenue: string;
      totalCollections: string;
      totalOutstandingBalance: string;
      saleCount: number;
      dailySummaryCount: number;
    }>;
    consolidated: {
      totalSalesRevenue: string;
      totalCollections: string;
      totalOutstandingBalance: string;
    };
  };
  karinderyaByPeriod: Array<{
    periodCode: string;
    periodName: string;
    salesRevenue: string;
    collections: string;
    count: number;
  }>;
  sariSariDataNote: string | null;
  purchasesByScope: {
    KARINDERYA: string;
    SARI_SARI_STORE: string;
    SHARED: string;
    TOTAL: string;
  };
  expensesByScope: {
    KARINDERYA: string;
    SARI_SARI_STORE: string;
    SHARED: string;
    TOTAL: string;
  };
  sharedCash: {
    physicalCashBalance: string;
    earmarkedInPool: { savings: string; grocery: string; bills: string; total: string };
    unallocatedWorkingCash: string;
    carriedForwardOpeningCapital: string;
    latestClosingDate: string | null;
  };
  partialPayments: {
    openSaleCount: number;
    totalOutstandingBalance: string;
  };
  lowStock: {
    count: number;
    items: Array<{
      id: string;
      name: string;
      businessUnitCode: string;
      currentStockBase: string;
      reorderLevel: string;
      unitCode: string;
    }>;
  };
  production: {
    batchCount: number;
    totalProduced: string;
    totalSold: string;
    totalFamilyConsumption: string;
    totalSpoiled: string;
    totalRemaining: string;
  };
}

export function DashboardPage() {
  const { reconnectVersion, liveSyncVersion } = useAuth();
  const todayStr = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' });
  const [startDate, setStartDate] = useState(todayStr);
  const [endDate, setEndDate] = useState(todayStr);
  const [buFilter, setBuFilter] = useState<'ALL' | 'KARINDERYA' | 'SARI_SARI_STORE'>('ALL');
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<DashboardData>(
        `/reports/dashboard?startDate=${startDate}&endDate=${endDate}`,
      );
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard.');
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard, reconnectVersion, liveSyncVersion]);

  const karSales = data?.sales.byBusinessUnit.find((b) => b.businessUnitCode === 'KARINDERYA');
  const sariSales = data?.sales.byBusinessUnit.find(
    (b) => b.businessUnitCode === 'SARI_SARI_STORE',
  );

  return (
    <div className="space-y-8">
      {/* Header & Date Controls */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-xl font-bold tracking-tight text-ink">Dashboard</h1>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="rounded-lg border border-line bg-white px-2.5 py-1.5 text-xs text-ink"
            aria-label="Start date"
          />
          <span className="text-xs text-ink-subtle">to</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="rounded-lg border border-line bg-white px-2.5 py-1.5 text-xs text-ink"
            aria-label="End date"
          />
          <select
            value={buFilter}
            onChange={(e) =>
              setBuFilter(e.target.value as 'ALL' | 'KARINDERYA' | 'SARI_SARI_STORE')
            }
            aria-label="Business filter"
            className="rounded-lg border border-line bg-white px-2.5 py-1.5 text-xs text-ink"
          >
            <option value="ALL">All</option>
            <option value="KARINDERYA">Karinderya</option>
            <option value="SARI_SARI_STORE">Sari-Sari</option>
          </select>
          <button
            type="button"
            onClick={() => void loadDashboard()}
            disabled={loading}
            aria-label="Refresh"
            className="rounded-lg border border-line bg-white p-1.5 text-ink-muted hover:bg-surface-subtle hover:text-ink"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800">
          {error}
        </div>
      )}

      {loading && !data && (
        <div className="space-y-4">
          <div className="h-24 animate-pulse rounded-xl bg-surface-subtle" />
          <div className="grid gap-4 md:grid-cols-2">
            <div className="h-44 animate-pulse rounded-xl bg-surface-subtle" />
            <div className="h-44 animate-pulse rounded-xl bg-surface-subtle" />
          </div>
        </div>
      )}

      {data && (
        <>
          {/* Single Ruled KPI Strip (No Stacked SaaS Cards) */}
          {buFilter === 'ALL' && (
            <section className="grid grid-cols-2 divide-y divide-line overflow-hidden rounded-xl border border-line bg-white lg:grid-cols-4 lg:divide-x lg:divide-y-0">
              <div className="p-4">
                <p className="text-xs font-medium text-ink-muted">Sales</p>
                <p className="mt-1 text-2xl font-bold tracking-tight text-ink tabular-nums">
                  {formatPHP(data.sales.consolidated.totalSalesRevenue)}
                </p>
              </div>
              <div className="border-l border-line p-4 lg:border-l-0">
                <p className="text-xs font-medium text-ink-muted">Collected</p>
                <p className="mt-1 text-2xl font-bold tracking-tight text-emerald-700 tabular-nums">
                  {formatPHP(data.sales.consolidated.totalCollections)}
                </p>
                {Number(data.partialPayments.totalOutstandingBalance) > 0 && (
                  <p className="mt-0.5 text-xs text-amber-700 tabular-nums">
                    Due {formatPHP(data.partialPayments.totalOutstandingBalance)}
                  </p>
                )}
              </div>
              <div className="p-4">
                <p className="text-xs font-medium text-ink-muted">Cash Pool</p>
                <p className="mt-1 text-2xl font-bold tracking-tight text-ink tabular-nums">
                  {formatPHP(data.sharedCash.physicalCashBalance)}
                </p>
                {Number(data.sharedCash.earmarkedInPool.total) > 0 && (
                  <p className="mt-0.5 text-xs text-ink-muted tabular-nums">
                    Saved {formatPHP(data.sharedCash.earmarkedInPool.savings)}
                  </p>
                )}
              </div>
              <div className="border-l border-line p-4 lg:border-l-0">
                <p className="text-xs font-medium text-ink-muted">Carry Forward</p>
                <p className="mt-1 text-2xl font-bold tracking-tight text-ink tabular-nums">
                  {formatPHP(data.sharedCash.carriedForwardOpeningCapital)}
                </p>
                {data.sharedCash.latestClosingDate && (
                  <p className="mt-0.5 text-xs text-ink-muted">
                    {data.sharedCash.latestClosingDate}
                  </p>
                )}
              </div>
            </section>
          )}

          {/* Two-Stall Split */}
          <section className="grid gap-4 md:grid-cols-2">
            {(buFilter === 'ALL' || buFilter === 'KARINDERYA') && (
              <div className="rounded-xl border border-line bg-white p-5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-karinderya-600" aria-hidden="true" />
                    <h2 className="text-base font-semibold text-ink">Karinderya</h2>
                  </div>
                  <Link
                    to="/karinderya/sales"
                    className="rounded-lg bg-karinderya-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-karinderya-700"
                  >
                    + Sale
                  </Link>
                </div>

                <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-line pt-4 text-sm">
                  <div>
                    <dt className="text-xs text-ink-muted">Sales</dt>
                    <dd className="mt-0.5 text-base font-bold text-ink tabular-nums">
                      {formatPHP(karSales?.totalSalesRevenue ?? '0.00')}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-ink-muted">Collected</dt>
                    <dd className="mt-0.5 text-base font-bold text-emerald-700 tabular-nums">
                      {formatPHP(karSales?.totalCollections ?? '0.00')}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-ink-muted">Purchases</dt>
                    <dd className="mt-0.5 font-semibold text-ink tabular-nums">
                      {formatPHP(data.purchasesByScope.KARINDERYA)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-ink-muted">Expenses</dt>
                    <dd className="mt-0.5 font-semibold text-rose-700 tabular-nums">
                      {formatPHP(data.expensesByScope.KARINDERYA)}
                    </dd>
                  </div>
                </dl>

                {data.karinderyaByPeriod.length > 0 && (
                  <div className="mt-4 space-y-1 border-t border-line pt-3 text-xs">
                    {data.karinderyaByPeriod.map((p) => (
                      <div key={p.periodCode} className="flex justify-between text-ink-muted">
                        <span>
                          {p.periodName} ({p.count})
                        </span>
                        <span className="font-semibold text-ink tabular-nums">
                          {formatPHP(p.salesRevenue)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {(buFilter === 'ALL' || buFilter === 'SARI_SARI_STORE') && (
              <div className="rounded-xl border border-line bg-white p-5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-sarisari-600" aria-hidden="true" />
                    <h2 className="text-base font-semibold text-ink">Sari-Sari</h2>
                  </div>
                  <Link
                    to="/sari-sari/sales"
                    className="rounded-lg bg-sarisari-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sarisari-700"
                  >
                    + Sale
                  </Link>
                </div>

                <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-line pt-4 text-sm">
                  <div>
                    <dt className="text-xs text-ink-muted">Sales</dt>
                    <dd className="mt-0.5 text-base font-bold text-ink tabular-nums">
                      {formatPHP(sariSales?.totalSalesRevenue ?? '0.00')}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-ink-muted">Collected</dt>
                    <dd className="mt-0.5 text-base font-bold text-emerald-700 tabular-nums">
                      {formatPHP(sariSales?.totalCollections ?? '0.00')}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-ink-muted">Purchases</dt>
                    <dd className="mt-0.5 font-semibold text-ink tabular-nums">
                      {formatPHP(data.purchasesByScope.SARI_SARI_STORE)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-ink-muted">Expenses</dt>
                    <dd className="mt-0.5 font-semibold text-rose-700 tabular-nums">
                      {formatPHP(data.expensesByScope.SARI_SARI_STORE)}
                    </dd>
                  </div>
                </dl>
              </div>
            )}
          </section>

          {/* Low Stock & Production */}
          <section className="grid gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-line bg-white p-5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-ink">
                  Low Stock ({data.lowStock.count})
                </h2>
                <Link to="/inventory" className="text-xs font-medium text-ink-muted hover:text-ink">
                  View all
                </Link>
              </div>
              {data.lowStock.items.length === 0 ? (
                <p className="mt-3 text-xs text-ink-muted">All stock levels OK</p>
              ) : (
                <ul className="mt-3 divide-y divide-line border-t border-line text-xs">
                  {data.lowStock.items.map((it) => (
                    <li key={it.id} className="flex items-center justify-between py-2">
                      <span className="font-medium text-ink">{it.name}</span>
                      <span className="font-semibold text-amber-700 tabular-nums">
                        {Number(it.currentStockBase)} / {Number(it.reorderLevel)} {it.unitCode}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-xl border border-line bg-white p-5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-ink">
                  Production ({data.production.batchCount})
                </h2>
                <Link
                  to="/production"
                  className="text-xs font-medium text-ink-muted hover:text-ink"
                >
                  Manage
                </Link>
              </div>
              <div className="mt-3 grid grid-cols-5 gap-2 border-t border-line pt-3 text-center text-xs">
                <div>
                  <p className="text-ink-muted">Made</p>
                  <p className="mt-0.5 font-bold text-ink tabular-nums">
                    {Number(data.production.totalProduced)}
                  </p>
                </div>
                <div>
                  <p className="text-ink-muted">Sold</p>
                  <p className="mt-0.5 font-bold text-emerald-700 tabular-nums">
                    {Number(data.production.totalSold)}
                  </p>
                </div>
                <div>
                  <p className="text-ink-muted">Family</p>
                  <p className="mt-0.5 font-bold text-ink tabular-nums">
                    {Number(data.production.totalFamilyConsumption)}
                  </p>
                </div>
                <div>
                  <p className="text-ink-muted">Waste</p>
                  <p className="mt-0.5 font-bold text-rose-700 tabular-nums">
                    {Number(data.production.totalSpoiled)}
                  </p>
                </div>
                <div>
                  <p className="text-ink-muted">Left</p>
                  <p className="mt-0.5 font-bold text-ink tabular-nums">
                    {Number(data.production.totalRemaining)}
                  </p>
                </div>
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
