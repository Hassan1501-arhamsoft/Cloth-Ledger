import { useEffect, useState } from 'react';
import {
  Wallet,
  Boxes,
  Store,
  Globe,
  ShoppingBag,
  TrendingUp,
  Receipt,
  BadgeDollarSign,
} from 'lucide-react';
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

export default function DashboardPage() {
  const [data, setData] = useState(null);
  const [channelData, setChannelData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);

  useEffect(() => {
    Promise.all([api.get('/dashboard'), api.get('/reports')])
      .then(([dashRes, repRes]) => {
        setData(dashRes.data);
        setChannelData(repRes.data.channelComparison || []);
      })
      .catch((err) =>
        setToast({
          type: 'error',
          message: err.response?.data?.message || 'Failed to load dashboard',
        })
      )
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <p className="text-sm text-slate-500">Loading business overview...</p>;
  }

  const state = data?.state || {};
  const metrics = data?.metrics || {};
  const recent = data?.recentTransactions || [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Business Dashboard</h1>
        <p className="text-sm text-slate-500">
          Live snapshot of your cash, stock, sales, expenses, and net profit
        </p>
      </div>

      <Toast toast={toast} onClose={() => setToast(null)} />

      {/* Top Row: Cash & Stock */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Current Cash Balance"
          value={formatPKR(state.currentCash)}
          subtitle={`Initial capital: ${formatPKR(state.initialCash)}`}
          icon={Wallet}
          accent={state.currentCash >= 0 ? 'emerald' : 'red'}
        />
        <StatCard
          title="Total Available Stock"
          value={`${metrics.totalAvailableStock || 0} suits`}
          subtitle={`Value: ${formatPKR(metrics.inventoryValue)} (Avg ${formatPKR(state.weightedAvgCost)}/suit)`}
          icon={Boxes}
          accent="blue"
        />
        <StatCard
          title="Local Stock"
          value={`${state.localStock || 0} suits`}
          subtitle="With local home seller"
          icon={Store}
          accent="indigo"
        />
        <StatCard
          title="Online Stock"
          value={`${state.onlineStock || 0} suits`}
          subtitle="Allocated to Shopify store"
          icon={Globe}
          accent="amber"
        />
      </div>

      {/* Second Row: Purchases, Sales, Expenses, Net Profit */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Total Purchases"
          value={formatPKR(metrics.totalPurchasesCost)}
          subtitle={`Paid: ${formatPKR(metrics.totalPurchasePaid)} (${state.totalPurchasedQty || 0} suits)`}
          icon={ShoppingBag}
          accent="slate"
        />
        <StatCard
          title="Total Fulfilled Sales"
          value={formatPKR(metrics.totalSalesRevenue)}
          subtitle={`Received: ${formatPKR(metrics.totalSalesReceived)} | Pending: ${formatPKR(metrics.totalPendingReceivables)}`}
          icon={TrendingUp}
          accent="blue"
        />
        <StatCard
          title="Total Expenses"
          value={formatPKR(metrics.totalExpenses)}
          subtitle={`Delivery fees: ${formatPKR(metrics.totalDeliveryCharges)}`}
          icon={Receipt}
          accent="amber"
        />
        <StatCard
          title="Estimated Net Profit"
          value={formatPKR(metrics.netProfit)}
          subtitle="Fulfilled profit minus expenses & losses"
          icon={BadgeDollarSign}
          accent={metrics.netProfit >= 0 ? 'emerald' : 'red'}
        />
      </div>

      {/* Chart + Recent Transactions */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
          <h2 className="text-sm font-semibold text-slate-900">Local vs Online Performance</h2>
          <p className="text-xs text-slate-500">Fulfilled revenue and net sale profit (PKR)</p>

          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={channelData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="channel" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip formatter={(val) => formatPKR(val)} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="revenue" name="Revenue" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                <Bar dataKey="profit" name="Sale Profit" fill="#10b981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-3">
          <h2 className="text-sm font-semibold text-slate-900">Recent Transactions</h2>
          <p className="text-xs text-slate-500">Latest 10 records across your ledger</p>

          <div className="mt-4 overflow-x-auto">
            {recent.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-400">
                No transactions yet. Start by adding your initial cash or first purchase.
              </p>
            ) : (
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                    <th className="pb-2.5 font-medium">Date</th>
                    <th className="pb-2.5 font-medium">Type</th>
                    <th className="pb-2.5 font-medium">Details</th>
                    <th className="pb-2.5 text-right font-medium">Cash Impact</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recent.map((item) => (
                    <tr key={`${item.type}-${item.id}`} className="hover:bg-slate-50">
                      <td className="py-2.5 whitespace-nowrap text-xs text-slate-600">
                        {formatDate(item.date)}
                      </td>
                      <td className="py-2.5 whitespace-nowrap">
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                          {item.type}
                        </span>
                      </td>
                      <td className="py-2.5">
                        <p className="font-medium text-slate-800">{item.title}</p>
                        <p className="text-xs text-slate-500">{item.detail}</p>
                      </td>
                      <td
                        className={`py-2.5 text-right whitespace-nowrap font-semibold text-xs ${
                          item.cashEffect > 0
                            ? 'text-emerald-600'
                            : item.cashEffect < 0
                            ? 'text-red-600'
                            : 'text-slate-400'
                        }`}
                      >
                        {item.cashEffect === 0
                          ? 'PKR 0'
                          : `${item.cashEffect > 0 ? '+' : '-'}${formatPKR(Math.abs(item.cashEffect))}`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}