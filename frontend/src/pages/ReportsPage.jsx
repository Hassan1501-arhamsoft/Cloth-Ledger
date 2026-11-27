import { useEffect, useState } from 'react';
import { Download, FileSpreadsheet } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';
import api from '../api/axios';
import StatCard from '../components/StatCard';
import Toast from '../components/Toast';
import { formatDate, formatPKR } from '../utils/formatters';
import { exportToCSV, exportToExcel } from '../utils/exportUtils';

export default function ReportsPage() {
  const [report, setReport] = useState(null);
  const [cashHistory, setCashHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);

  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [periodMode, setPeriodMode] = useState('daily'); // 'daily' | 'weekly' | 'monthly'

  const fetchReports = async () => {
    setLoading(true);
    try {
      const params = {};
      if (startDate) params.startDate = startDate;
      if (endDate) params.endDate = endDate;

      const [repRes, cashRes] = await Promise.all([
        api.get('/reports', { params }),
        api.get('/cash', { params }),
      ]);

      setReport(repRes.data);
      setCashHistory(cashRes.data.history || []);
    } catch (err) {
      setToast({
        type: 'error',
        message: err.response?.data?.message || 'Failed to load reports',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReports();
  }, [startDate, endDate]);

  if (loading && !report) {
    return <p className="text-sm text-slate-500">Generating reports...</p>;
  }

  const state = report?.state || {};
  const metrics = report?.metrics || {};
  const summary = report?.periodSummary || {};
  const channelComparison = report?.channelComparison || [];
  const records = report?.records || { sales: [], purchases: [], expenses: [] };

  const seriesData =
    periodMode === 'daily'
      ? report?.dailySales || []
      : periodMode === 'weekly'
      ? report?.weeklySales || []
      : report?.monthlySales || [];

  // Export formatters
  const buildSalesRows = () =>
    records.sales.map((s) => ({
      Date: formatDate(s.saleDate),
      Channel: s.channel.toUpperCase(),
      Quantity: s.quantitySold,
      SellingPricePerSuit_PKR: s.sellingPricePerSuit,
      TotalSaleAmount_PKR: s.totalSaleAmount,
      AmountReceived_PKR: s.amountReceived,
      RemainingAmount_PKR: s.remainingAmount,
      DeliveryCharge_PKR: s.deliveryCharge || 0,
      CostPerSuitAtSale_PKR: s.costPerSuitAtSale,
      SaleProfit_PKR: s.saleProfit,
      Fulfillment: s.fulfillmentStatus,
      PaymentStatus: s.paymentStatus,
      Notes: s.notes || '',
    }));

  const buildPurchaseRows = () =>
    records.purchases.map((p) => ({
      Date: formatDate(p.purchaseDate),
      Supplier: p.supplierName || '',
      SuitItems:
        p.items && p.items.length > 0
          ? p.items
              .map(
                (it) =>
                  `[${it.category}] ${it.suitName}: ${it.quantity} x PKR ${it.costPerSuit} (${it.localQty}L/${it.onlineQty}O)`
              )
              .join(' | ')
          : `${p.quantity} suits @ PKR ${p.costPerSuit}`,
      TotalQuantity: p.quantity,
      AvgCostPerSuit_PKR: p.costPerSuit,
      TravelExpense_PKR: p.travelExpense || 0,
      OtherExpense_PKR: p.otherExpense || 0,
      TotalPurchaseCost_PKR: p.totalPurchaseCost,
      EffectiveCostPerSuit_PKR: p.effectiveCostPerSuit,
      PaymentMade_PKR: p.paymentMade,
      LocalQty: p.localQty,
      OnlineQty: p.onlineQty,
      Notes: p.notes || '',
    }));

  const buildExpenseRows = () =>
    records.expenses.map((e) => ({
      Date: formatDate(e.date),
      Title: e.title,
      Channel: e.channel.toUpperCase(),
      Status: e.paymentStatus,
      Amount_PKR: e.amount,
      Description: e.description || '',
    }));

  const buildCashRows = () =>
    cashHistory.map((c) => ({
      Date: formatDate(c.date),
      Category: c.category,
      Direction: c.direction.toUpperCase(),
      Amount_PKR: c.amount,
      Description: c.description,
    }));

  const handleFullExcelExport = () => {
    exportToExcel('cloth-ledger-report.xlsx', [
      {
        sheetName: 'Business Summary',
        rows: [
          { Metric: 'Current Cash Balance (PKR)', Value: state.currentCash || 0 },
          { Metric: 'Initial Investment (PKR)', Value: state.initialCash || 0 },
          { Metric: 'Local Stock (Suits)', Value: state.localStock || 0 },
          { Metric: 'Online Stock (Suits)', Value: state.onlineStock || 0 },
          { Metric: 'Total Available Stock (Suits)', Value: metrics.totalAvailableStock || 0 },
          { Metric: 'Weighted Avg Cost Per Suit (PKR)', Value: state.weightedAvgCost || 0 },
          { Metric: 'Current Inventory Value (PKR)', Value: metrics.inventoryValue || 0 },
          { Metric: 'Period Sales Revenue (PKR)', Value: summary.salesRevenue || 0 },
          { Metric: 'Period Purchases Cost (PKR)', Value: summary.purchasesCost || 0 },
          { Metric: 'Period Expenses Cost (PKR)', Value: summary.expensesCost || 0 },
          { Metric: 'Period Estimated Profit (PKR)', Value: summary.estimatedProfit || 0 },
          { Metric: 'All-Time Net Profit (PKR)', Value: metrics.netProfit || 0 },
        ],
      },
      { sheetName: 'Fulfilled Sales', rows: buildSalesRows() },
      { sheetName: 'Purchases', rows: buildPurchaseRows() },
      { sheetName: 'Expenses', rows: buildExpenseRows() },
      { sheetName: 'Cash History', rows: buildCashRows() },
    ]);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Reports & Data Export</h1>
          <p className="text-sm text-slate-500">
            Analyze daily, weekly, and monthly performance and download CSV or Excel reports
          </p>
        </div>

        <button
          type="button"
          onClick={handleFullExcelExport}
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800"
        >
          <FileSpreadsheet className="h-4 w-4" />
          Export Full Excel (.xlsx)
        </button>
      </div>

      <Toast toast={toast} onClose={() => setToast(null)} />

      {/* Date Range Filter + CSV Export Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-700">Date Range:</span>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
          />
          <span className="text-xs text-slate-400">to</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
          />
          {(startDate || endDate) && (
            <button
              type="button"
              onClick={() => {
                setStartDate('');
                setEndDate('');
              }}
              className="text-xs font-medium text-blue-600 hover:underline px-1"
            >
              All Time
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => exportToCSV('sales-report.csv', buildSalesRows())}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            Sales CSV
          </button>
          <button
            type="button"
            onClick={() => exportToCSV('purchases-report.csv', buildPurchaseRows())}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            Purchases CSV
          </button>
          <button
            type="button"
            onClick={() => exportToCSV('expenses-report.csv', buildExpenseRows())}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            Expenses CSV
          </button>
          <button
            type="button"
            onClick={() => exportToCSV('cash-history.csv', buildCashRows())}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            Cash CSV
          </button>
        </div>
      </div>

      {/* Period Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Fulfilled Sales (Period)"
          value={formatPKR(summary.salesRevenue)}
          accent="blue"
        />
        <StatCard
          title="Purchases (Period)"
          value={formatPKR(summary.purchasesCost)}
          accent="slate"
        />
        <StatCard
          title="Expenses (Period)"
          value={formatPKR(summary.expensesCost)}
          accent="amber"
        />
        <StatCard
          title="Estimated Profit (Period)"
          value={formatPKR(summary.estimatedProfit)}
          accent={summary.estimatedProfit >= 0 ? 'emerald' : 'red'}
        />
      </div>

      {/* Daily / Weekly / Monthly Chart & Table */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Sales & Profit Breakdown</h2>
            <p className="text-xs text-slate-500">Switch between daily, weekly, and monthly views</p>
          </div>

          <div className="flex gap-1.5">
            {[
              { id: 'daily', label: 'Daily Sales' },
              { id: 'weekly', label: 'Weekly Sales' },
              { id: 'monthly', label: 'Monthly Sales' },
            ].map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => setPeriodMode(mode.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  periodMode === mode.id
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>
        </div>

        {seriesData.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-400">
            No fulfilled sales in the selected period.
          </p>
        ) : (
          <>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={seriesData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="period" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(val) => formatPKR(val)} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="revenue" name="Sales Revenue" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="profit" name="Sale Profit" fill="#10b981" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="overflow-x-auto pt-2">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                    <th className="pb-2 font-medium">
                      {periodMode === 'weekly' ? 'Week Starting' : 'Period'}
                    </th>
                    <th className="pb-2 font-medium">Orders</th>
                    <th className="pb-2 font-medium">Suits Sold</th>
                    <th className="pb-2 font-medium">Sales Revenue</th>
                    <th className="pb-2 font-medium">Sale Profit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {seriesData.map((row) => (
                    <tr key={row.period}>
                      <td className="py-2.5 font-medium text-slate-800">{row.period}</td>
                      <td className="py-2.5 text-slate-600">{row.orders}</td>
                      <td className="py-2.5 text-slate-600">{row.units} suits</td>
                      <td className="py-2.5 font-semibold text-slate-900">
                        {formatPKR(row.revenue)}
                      </td>
                      <td
                        className={`py-2.5 font-semibold ${
                          row.profit >= 0 ? 'text-emerald-600' : 'text-red-600'
                        }`}
                      >
                        {formatPKR(row.profit)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Local vs Online & Current Inventory Snapshot */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-900">Local vs Online Sales</h2>
          <table className="mt-4 w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                <th className="pb-2 font-medium">Channel</th>
                <th className="pb-2 font-medium">Suits</th>
                <th className="pb-2 font-medium">Revenue</th>
                <th className="pb-2 font-medium">Profit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {channelComparison.map((c) => (
                <tr key={c.channel}>
                  <td className="py-3 font-semibold text-slate-900">{c.channel}</td>
                  <td className="py-3 text-slate-600">{c.unitsSold} suits</td>
                  <td className="py-3 font-medium text-slate-900">{formatPKR(c.revenue)}</td>
                  <td className="py-3 font-semibold text-emerald-700">{formatPKR(c.profit)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-900">Current Inventory & Cash Snapshot</h2>
          <dl className="mt-4 space-y-2.5 text-sm">
            <div className="flex justify-between">
              <dt className="text-slate-500">Local Available Stock</dt>
              <dd className="font-semibold text-slate-900">{state.localStock || 0} suits</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Online Available Stock</dt>
              <dd className="font-semibold text-slate-900">{state.onlineStock || 0} suits</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Weighted-Average Cost / Suit</dt>
              <dd className="font-semibold text-slate-900">{formatPKR(state.weightedAvgCost)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Total Inventory Asset Value</dt>
              <dd className="font-semibold text-blue-700">{formatPKR(metrics.inventoryValue)}</dd>
            </div>
            <div className="flex justify-between border-t border-slate-100 pt-2.5">
              <dt className="text-slate-500">Current Cash in Hand/Bank</dt>
              <dd className="font-bold text-emerald-700">{formatPKR(state.currentCash)}</dd>
            </div>
          </dl>
        </div>
      </div>
    </div>
  );
}