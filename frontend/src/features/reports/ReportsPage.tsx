import { useCallback, useEffect, useState } from 'react';
import { BarChart3, Download, Printer } from 'lucide-react';
import { apiRequest } from '../../lib/api-client';
import { buildCsvContent } from '../../lib/csv';
import { formatPHP } from '../../lib/format';
import { DailyCashClosing, ProductionBatch } from '../../types/domain';
import { useAuth } from '../auth/AuthContext';

interface SalesByItemResponse {
  includesSariSariSummaries: boolean;
  note: string | null;
  items: Array<{
    businessUnitCode: string;
    itemName: string;
    servingName: string | null;
    totalQuantity: string;
    totalRevenue: string;
  }>;
}

interface PartialPaymentRow {
  saleId: string;
  businessUnitCode: string;
  businessDate: string;
  customerReference: string | null;
  totalAmount: string;
  totalPaid: string;
  outstandingBalance: string;
  paymentStatus: string;
}

interface ProductionSummaryResponse {
  totals: {
    batchCount: number;
    totalProduced: string;
    totalSold: string;
    totalFamilyConsumption: string;
    totalSpoiled: string;
    totalRemaining: string;
  };
  batches: ProductionBatch[];
}

interface FinancialPerformanceResponse {
  reportBasisDisclaimer: string;
  byBusinessUnit: Array<{
    businessUnitCode: string;
    salesRevenue: string;
    cashCollections: string;
    outstandingReceivables: string;
    inventoryPurchasesRecorded: string;
    operatingExpenses: string;
    accountingNote: string;
  }>;
  sharedUnallocated: {
    sharedExpenses: string;
    sharedPurchases: string;
    unpaidBillsCount: number;
    unpaidBillsTotal: string;
  };
  internalConsumptionSummary: {
    count: number;
    totalCostBasis: string;
    note: string;
  };
  consolidated: {
    totalSalesRevenue: string;
    totalCollections: string;
    totalOutstandingBalance: string;
    totalOperatingExpenses: string;
    totalInventoryPurchases: string;
    sharedCashPoolBalance: string;
    totalSavingsEarmarkedInPeriod: string;
  };
  closingsHistory: DailyCashClosing[];
}

export function ReportsPage() {
  const { reconnectVersion, liveSyncVersion } = useAuth();
  const todayStr = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' });
  const [startDate, setStartDate] = useState(todayStr);
  const [endDate, setEndDate] = useState(todayStr);
  const [tab, setTab] = useState<'FINANCIAL' | 'ITEMS' | 'PARTIAL' | 'PRODUCTION'>('FINANCIAL');

  const [financial, setFinancial] = useState<FinancialPerformanceResponse | null>(null);
  const [byItem, setByItem] = useState<SalesByItemResponse | null>(null);
  const [partialRows, setPartialRows] = useState<PartialPaymentRow[]>([]);
  const [production, setProduction] = useState<ProductionSummaryResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadReports = useCallback(async () => {
    setError(null);
    try {
      const qs = `?startDate=${startDate}&endDate=${endDate}`;
      const [fin, items, partials, prod] = await Promise.all([
        apiRequest<FinancialPerformanceResponse>(`/reports/financial-performance${qs}`),
        apiRequest<SalesByItemResponse>(`/reports/sales-by-item${qs}`),
        apiRequest<PartialPaymentRow[]>('/reports/partial-payments'),
        apiRequest<ProductionSummaryResponse>(`/reports/production-summary${qs}`),
      ]);
      setFinancial(fin);
      setByItem(items);
      setPartialRows(partials);
      setProduction(prod);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load reports.');
    }
  }, [startDate, endDate]);

  useEffect(() => {
    void loadReports();
  }, [loadReports, reconnectVersion, liveSyncVersion]);

  const handleExportCsv = () => {
    let csv = '';
    let filename = `fbms-report-${startDate}-to-${endDate}.csv`;

    if (tab === 'FINANCIAL' && financial) {
      filename = `fbms-financial-${startDate}-to-${endDate}.csv`;
      csv = buildCsvContent(
        [
          'Business Unit',
          'Sales Revenue',
          'Cash Collections',
          'Outstanding',
          'Purchases',
          'Expenses',
        ],
        financial.byBusinessUnit.map((b) => [
          b.businessUnitCode,
          b.salesRevenue,
          b.cashCollections,
          b.outstandingReceivables,
          b.inventoryPurchasesRecorded,
          b.operatingExpenses,
        ]),
      );
    } else if (tab === 'ITEMS' && byItem) {
      filename = `fbms-sales-by-item-${startDate}-to-${endDate}.csv`;
      csv = buildCsvContent(
        ['Business Unit', 'Item', 'Serving', 'Quantity', 'Revenue'],
        byItem.items.map((i) => [
          i.businessUnitCode,
          i.itemName,
          i.servingName ?? '',
          i.totalQuantity,
          i.totalRevenue,
        ]),
      );
    } else if (tab === 'PARTIAL') {
      filename = `fbms-partial-payments-${todayStr}.csv`;
      csv = buildCsvContent(
        ['Date', 'Business Unit', 'Customer', 'Total', 'Paid', 'Outstanding', 'Status'],
        partialRows.map((p) => [
          p.businessDate,
          p.businessUnitCode,
          p.customerReference ?? '',
          p.totalAmount,
          p.totalPaid,
          p.outstandingBalance,
          p.paymentStatus,
        ]),
      );
    } else if (tab === 'PRODUCTION' && production) {
      filename = `fbms-production-${startDate}-to-${endDate}.csv`;
      csv = buildCsvContent(
        ['Date', 'Product', 'Produced', 'Sold', 'Family Consumption', 'Spoiled', 'Remaining'],
        production.batches.map((b) => [
          b.businessDate,
          b.productLabel,
          b.quantityProduced,
          b.soldQuantity,
          b.familyConsumptionQuantity,
          b.spoiledQuantity,
          b.remainingQuantity,
        ]),
      );
    }

    if (!csv) return;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-white">
            <BarChart3 className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-slate-900">Reports &amp; Financial Overview</h2>
            <p className="text-sm text-slate-600">
              Separate business performance, consolidated shared cash pool, and operational
              summaries
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
          />
          <span className="text-xs text-slate-500">to</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
          />
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-4 w-4" /> Export CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-sm font-semibold text-white hover:bg-slate-800"
          >
            <Printer className="h-4 w-4" /> Print
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      <div className="flex flex-wrap gap-2 print:hidden">
        {(
          [
            ['FINANCIAL', 'Business & Consolidated'],
            ['ITEMS', 'Sales by Menu / Product'],
            ['PARTIAL', `Partial Payments (${partialRows.length})`],
            ['PRODUCTION', 'Production & Family Use'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`rounded-xl px-4 py-2 text-sm font-semibold ${
              tab === key
                ? 'bg-slate-900 text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'FINANCIAL' && financial && (
        <div className="space-y-4">
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-950">
            <strong>Accounting Basis Notice:</strong> {financial.reportBasisDisclaimer}
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {financial.byBusinessUnit.map((bu) => (
              <div
                key={bu.businessUnitCode}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <h3 className="text-base font-bold text-slate-900">{bu.businessUnitCode}</h3>
                <dl className="mt-3 space-y-2 text-sm">
                  <div className="flex justify-between">
                    <dt className="text-slate-600">Sales Revenue (Accrual)</dt>
                    <dd className="font-semibold text-slate-900">{formatPHP(bu.salesRevenue)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-600">Cash Collections</dt>
                    <dd className="font-semibold text-emerald-700">
                      {formatPHP(bu.cashCollections)}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-600">Inventory Purchases Recorded</dt>
                    <dd className="font-semibold text-slate-900">
                      {formatPHP(bu.inventoryPurchasesRecorded)}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-600">Operating Expenses</dt>
                    <dd className="font-semibold text-rose-700">
                      {formatPHP(bu.operatingExpenses)}
                    </dd>
                  </div>
                </dl>
                <p className="mt-3 rounded-lg bg-slate-50 p-2.5 text-xs text-slate-500">
                  {bu.accountingNote}
                </p>
              </div>
            ))}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="text-base font-bold text-slate-900">
              Consolidated Cash &amp; Shared Unallocated Costs
            </h3>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-sm">
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Combined Sales</p>
                <p className="text-lg font-bold text-slate-900">
                  {formatPHP(financial.consolidated.totalSalesRevenue)}
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Combined Collections</p>
                <p className="text-lg font-bold text-emerald-700">
                  {formatPHP(financial.consolidated.totalCollections)}
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Shared Unallocated Expenses</p>
                <p className="text-lg font-bold text-rose-700">
                  {formatPHP(financial.sharedUnallocated.sharedExpenses)}
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Shared Cash Pool Balance</p>
                <p className="text-lg font-bold text-slate-900">
                  {formatPHP(financial.consolidated.sharedCashPoolBalance)}
                </p>
              </div>
            </div>
            <p className="mt-3 text-xs text-slate-500">
              Internal consumption recorded ({financial.internalConsumptionSummary.count} records,
              cost basis {formatPHP(financial.internalConsumptionSummary.totalCostBasis)}):{' '}
              {financial.internalConsumptionSummary.note}
            </p>
          </div>
        </div>
      )}

      {tab === 'ITEMS' && byItem && (
        <div className="space-y-3">
          {byItem.note && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              {byItem.note}
            </div>
          )}
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Unit</th>
                  <th className="px-4 py-3">Item / Serving</th>
                  <th className="px-4 py-3 text-right">Qty Sold</th>
                  <th className="px-4 py-3 text-right">Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {byItem.items.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-6 text-center text-slate-500">
                      No itemized sales in this date range.
                    </td>
                  </tr>
                ) : (
                  byItem.items.map((row, idx) => (
                    <tr key={`${row.itemName}-${idx}`}>
                      <td className="px-4 py-3 text-xs text-slate-600">{row.businessUnitCode}</td>
                      <td className="px-4 py-3 font-medium text-slate-900">
                        {row.itemName}
                        {row.servingName ? ` (${row.servingName})` : ''}
                      </td>
                      <td className="px-4 py-3 text-right">{Number(row.totalQuantity)}</td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-900">
                        {formatPHP(row.totalRevenue)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'PARTIAL' && (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Unit</th>
                <th className="px-4 py-3">Customer Ref</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3 text-right">Paid</th>
                <th className="px-4 py-3 text-right">Outstanding</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {partialRows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                    No open partial-payment balances.
                  </td>
                </tr>
              ) : (
                partialRows.map((p) => (
                  <tr key={p.saleId}>
                    <td className="px-4 py-3 text-xs text-slate-600">{p.businessDate}</td>
                    <td className="px-4 py-3 text-xs">{p.businessUnitCode}</td>
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {p.customerReference || '—'}
                    </td>
                    <td className="px-4 py-3 text-right">{formatPHP(p.totalAmount)}</td>
                    <td className="px-4 py-3 text-right text-emerald-700">
                      {formatPHP(p.totalPaid)}
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-amber-800">
                      {formatPHP(p.outstandingBalance)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'PRODUCTION' && production && (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Food Item</th>
                <th className="px-4 py-3 text-right">Produced</th>
                <th className="px-4 py-3 text-right">Sold</th>
                <th className="px-4 py-3 text-right">Family</th>
                <th className="px-4 py-3 text-right">Spoiled</th>
                <th className="px-4 py-3 text-right">Remaining</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {production.batches.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-6 text-center text-slate-500">
                    No production batches recorded in this range.
                  </td>
                </tr>
              ) : (
                production.batches.map((b) => (
                  <tr key={b.id}>
                    <td className="px-4 py-3 text-xs text-slate-600">{b.businessDate}</td>
                    <td className="px-4 py-3 font-medium text-slate-900">{b.productLabel}</td>
                    <td className="px-4 py-3 text-right">{Number(b.quantityProduced)}</td>
                    <td className="px-4 py-3 text-right text-emerald-700">
                      {Number(b.soldQuantity)}
                    </td>
                    <td className="px-4 py-3 text-right text-indigo-700">
                      {Number(b.familyConsumptionQuantity)}
                    </td>
                    <td className="px-4 py-3 text-right text-rose-700">
                      {Number(b.spoiledQuantity)}
                    </td>
                    <td className="px-4 py-3 text-right font-bold">
                      {Number(b.remainingQuantity)} {b.unit.code}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
