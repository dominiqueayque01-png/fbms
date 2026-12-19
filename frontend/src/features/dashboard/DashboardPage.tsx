import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ChefHat,
  RefreshCw,
  Store,
  UtensilsCrossed,
  Wallet,
  TrendingUp,
} from 'lucide-react';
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
  const { user, reconnectVersion, liveSyncVersion } = useAuth();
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
      setError(err instanceof Error ? err.message : 'Failed to load dashboard overview.');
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
    <div className="space-y-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Consolidated Dashboard</h2>
          <p className="text-sm text-slate-600">
            Welcome, <span className="font-medium text-slate-900">{user?.fullName}</span> · Live
            figures in Asia/Manila time
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            aria-label="Start date"
          />
          <span className="text-xs text-slate-500">to</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            aria-label="End date"
          />
          <select
            value={buFilter}
            onChange={(e) =>
              setBuFilter(e.target.value as 'ALL' | 'KARINDERYA' | 'SARI_SARI_STORE')
            }
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="ALL">Consolidated + Both Units</option>
            <option value="KARINDERYA">Karinderya Only</option>
            <option value="SARI_SARI_STORE">Sari-Sari Store Only</option>
          </select>
          <button
            type="button"
            onClick={() => void loadDashboard()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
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

      {data && (
        <>
          {/* Consolidated Top KPIs */}
          {buFilter === 'ALL' && (
            <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <p className="flex items-center gap-1.5 text-xs font-semibold uppercase text-slate-500">
                  <TrendingUp className="h-3.5 w-3.5" /> Combined Sales
                </p>
                <p className="mt-1 text-2xl font-bold text-slate-900">
                  {formatPHP(data.sales.consolidated.totalSalesRevenue)}
                </p>
                <p className="mt-1 text-xs text-slate-500">Revenue (accrual basis)</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <p className="text-xs font-semibold uppercase text-slate-500">
                  Collections Received
                </p>
                <p className="mt-1 text-2xl font-bold text-emerald-700">
                  {formatPHP(data.sales.consolidated.totalCollections)}
                </p>
                <p className="mt-1 text-xs text-amber-700">
                  Outstanding: {formatPHP(data.partialPayments.totalOutstandingBalance)} (
                  {data.partialPayments.openSaleCount} open)
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <p className="flex items-center gap-1.5 text-xs font-semibold uppercase text-slate-500">
                  <Wallet className="h-3.5 w-3.5" /> Shared Cash Pool
                </p>
                <p className="mt-1 text-2xl font-bold text-slate-900">
                  {formatPHP(data.sharedCash.physicalCashBalance)}
                </p>
                <p className="mt-1 text-xs text-indigo-700">
                  Earmarked: {formatPHP(data.sharedCash.earmarkedInPool.total)} (Savings:{' '}
                  {formatPHP(data.sharedCash.earmarkedInPool.savings)})
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <p className="text-xs font-semibold uppercase text-slate-500">
                  Working Capital Carried Forward
                </p>
                <p className="mt-1 text-2xl font-bold text-emerald-700">
                  {formatPHP(data.sharedCash.carriedForwardOpeningCapital)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {data.sharedCash.latestClosingDate
                    ? `From ${data.sharedCash.latestClosingDate} closing`
                    : 'No daily closing recorded yet'}
                </p>
              </div>
            </section>
          )}

          {/* Separate Business Unit Cards */}
          <section className="grid gap-4 md:grid-cols-2">
            {(buFilter === 'ALL' || buFilter === 'KARINDERYA') && (
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-karinderya-100 text-karinderya-700">
                      <UtensilsCrossed className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-slate-900">Karinderya</h3>
                      <p className="text-xs text-slate-500">Breakfast 5–10 AM · Lunch 10 AM–2 PM</p>
                    </div>
                  </div>
                  <Link
                    to="/karinderya/sales"
                    className="rounded-lg bg-karinderya-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-karinderya-700"
                  >
                    + New Sale
                  </Link>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                  <div className="rounded-xl bg-slate-50 p-3">
                    <p className="text-xs text-slate-500">Sales Revenue</p>
                    <p className="text-lg font-bold text-slate-900">
                      {formatPHP(karSales?.totalSalesRevenue ?? '0.00')}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3">
                    <p className="text-xs text-slate-500">Collections</p>
                    <p className="text-lg font-bold text-emerald-700">
                      {formatPHP(karSales?.totalCollections ?? '0.00')}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3">
                    <p className="text-xs text-slate-500">Purchases</p>
                    <p className="font-semibold text-slate-900">
                      {formatPHP(data.purchasesByScope.KARINDERYA)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3">
                    <p className="text-xs text-slate-500">Expenses</p>
                    <p className="font-semibold text-rose-700">
                      {formatPHP(data.expensesByScope.KARINDERYA)}
                    </p>
                  </div>
                </div>

                {data.karinderyaByPeriod.length > 0 && (
                  <div className="mt-3 space-y-1 border-t border-slate-100 pt-3 text-xs">
                    {data.karinderyaByPeriod.map((p) => (
                      <div key={p.periodCode} className="flex justify-between text-slate-600">
                        <span>
                          {p.periodName} ({p.count} orders)
                        </span>
                        <span className="font-semibold text-slate-900">
                          {formatPHP(p.salesRevenue)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {(buFilter === 'ALL' || buFilter === 'SARI_SARI_STORE') && (
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sarisari-100 text-sarisari-700">
                      <Store className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-slate-900">Sari-Sari Store</h3>
                      <p className="text-xs text-slate-500">Hours not configured · Retail/Tingi</p>
                    </div>
                  </div>
                  <Link
                    to="/sari-sari/sales"
                    className="rounded-lg bg-sarisari-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sarisari-700"
                  >
                    + New Sale
                  </Link>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                  <div className="rounded-xl bg-slate-50 p-3">
                    <p className="text-xs text-slate-500">Sales Revenue</p>
                    <p className="text-lg font-bold text-slate-900">
                      {formatPHP(sariSales?.totalSalesRevenue ?? '0.00')}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3">
                    <p className="text-xs text-slate-500">Collections</p>
                    <p className="text-lg font-bold text-emerald-700">
                      {formatPHP(sariSales?.totalCollections ?? '0.00')}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3">
                    <p className="text-xs text-slate-500">Purchases</p>
                    <p className="font-semibold text-slate-900">
                      {formatPHP(data.purchasesByScope.SARI_SARI_STORE)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3">
                    <p className="text-xs text-slate-500">Expenses</p>
                    <p className="font-semibold text-rose-700">
                      {formatPHP(data.expensesByScope.SARI_SARI_STORE)}
                    </p>
                  </div>
                </div>

                {data.sariSariDataNote && (
                  <p className="mt-3 rounded-lg bg-amber-50 p-2.5 text-xs text-amber-900">
                    {data.sariSariDataNote}
                  </p>
                )}
              </div>
            )}
          </section>

          {/* Alerts & Food Production Row */}
          <section className="grid gap-4 md:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-base font-semibold text-slate-900">
                  <AlertTriangle className="h-4 w-4 text-amber-600" />
                  Low-Stock Alerts ({data.lowStock.count})
                </h3>
                <Link to="/inventory" className="text-xs font-semibold text-slate-700 underline">
                  View Inventory
                </Link>
              </div>
              {data.lowStock.items.length === 0 ? (
                <p className="mt-3 text-sm text-slate-500">
                  No items currently below reorder level.
                </p>
              ) : (
                <ul className="mt-3 space-y-1.5 text-sm">
                  {data.lowStock.items.map((it) => (
                    <li
                      key={it.id}
                      className="flex items-center justify-between rounded-lg bg-amber-50/70 px-3 py-1.5 text-xs"
                    >
                      <span className="font-medium text-slate-900">{it.name}</span>
                      <span className="font-semibold text-amber-900">
                        {Number(it.currentStockBase)} / {Number(it.reorderLevel)} {it.unitCode}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-base font-semibold text-slate-900">
                  <ChefHat className="h-4 w-4 text-karinderya-700" />
                  Food Production Summary ({data.production.batchCount} batches)
                </h3>
                <Link to="/production" className="text-xs font-semibold text-slate-700 underline">
                  Manage Batches
                </Link>
              </div>
              <div className="mt-3 grid grid-cols-5 gap-2 rounded-xl bg-slate-50 p-3 text-center text-xs">
                <div>
                  <p className="text-slate-500">Produced</p>
                  <p className="font-bold text-slate-900">
                    {Number(data.production.totalProduced)}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Sold</p>
                  <p className="font-bold text-emerald-700">{Number(data.production.totalSold)}</p>
                </div>
                <div>
                  <p className="text-slate-500">Family</p>
                  <p className="font-bold text-indigo-700">
                    {Number(data.production.totalFamilyConsumption)}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Spoiled</p>
                  <p className="font-bold text-rose-700">{Number(data.production.totalSpoiled)}</p>
                </div>
                <div>
                  <p className="text-slate-500">Left</p>
                  <p className="font-bold text-slate-900">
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
