import { useEffect, useState } from 'react';
import { Percent, Save, Plus, Trash2, Search, BadgeDollarSign, UserCheck } from 'lucide-react';
import api from '../api/axios';
import StatCard from '../components/StatCard';
import Toast from '../components/Toast';
import ConfirmModal from '../components/ConfirmModal';
import { formatDate, formatPKR, todayInputDate } from '../utils/formatters';

export default function ProfitSharePage() {
  const [metrics, setMetrics] = useState({});
  const [sharing, setSharing] = useState({});
  const [payouts, setPayouts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);

  // Settings Form
  const [settingsForm, setSettingsForm] = useState({
    localProfitPercent: '0',
    onlineProfitPercent: '0',
    profitShareMode: 'channel_net',
  });
  const [savingSettings, setSavingSettings] = useState(false);

  // Payout Form
  const [payoutForm, setPayoutForm] = useState({
    date: todayInputDate(),
    channel: 'local',
    amount: '',
    notes: '',
  });
  const [submittingPayout, setSubmittingPayout] = useState(false);

  // Filters & Delete
  const [channelFilter, setChannelFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const fetchProfitShare = async (syncForm = false) => {
    setLoading(true);
    try {
      const params = {};
      if (channelFilter !== 'all') params.channel = channelFilter;
      if (search) params.search = search;
      if (startDate) params.startDate = startDate;
      if (endDate) params.endDate = endDate;

      const res = await api.get('/profit-share', { params });
      const ps = res.data.profitSharing || {};

      setMetrics(res.data.metrics || {});
      setSharing(ps);
      setPayouts(res.data.payouts || []);

      if (syncForm) {
        setSettingsForm({
          localProfitPercent: String(ps.localProfitPercent ?? 0),
          onlineProfitPercent: String(ps.onlineProfitPercent ?? 0),
          profitShareMode: ps.profitShareMode || 'channel_net',
        });
      }
    } catch (err) {
      setToast({
        type: 'error',
        message: err.response?.data?.message || 'Failed to load profit sharing data',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProfitShare(true);
  }, []);

  useEffect(() => {
    fetchProfitShare(false);
  }, [channelFilter, search, startDate, endDate]);

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSavingSettings(true);
    setToast(null);

    try {
      const res = await api.put('/profit-share/settings', {
        localProfitPercent: Number(settingsForm.localProfitPercent),
        onlineProfitPercent: Number(settingsForm.onlineProfitPercent),
        profitShareMode: settingsForm.profitShareMode,
      });

      setMetrics(res.data.metrics || {});
      setSharing(res.data.profitSharing || {});
      setToast({ type: 'success', message: 'Profit sharing percentages saved and recalculated.' });
    } catch (err) {
      setToast({
        type: 'error',
        message: err.response?.data?.message || 'Failed to save settings',
      });
    } finally {
      setSavingSettings(false);
    }
  };

  const handleAddPayout = async (e) => {
    e.preventDefault();
    setSubmittingPayout(true);
    setToast(null);

    try {
      await api.post('/profit-share/payouts', {
        date: payoutForm.date,
        channel: payoutForm.channel,
        amount: Number(payoutForm.amount),
        notes: payoutForm.notes,
      });

      setToast({ type: 'success', message: 'Partner payout recorded and cash balance updated.' });
      setPayoutForm({
        date: todayInputDate(),
        channel: payoutForm.channel,
        amount: '',
        notes: '',
      });
      fetchProfitShare(false);
    } catch (err) {
      setToast({
        type: 'error',
        message: err.response?.data?.message || 'Failed to record payout',
      });
    } finally {
      setSubmittingPayout(false);
    }
  };

  const handleDeletePayout = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/profit-share/payouts/${deleteTarget._id}`);
      setToast({ type: 'success', message: 'Payout deleted and cash balance restored.' });
      setDeleteTarget(null);
      fetchProfitShare(false);
    } catch (err) {
      setToast({
        type: 'error',
        message: err.response?.data?.message || 'Failed to delete payout',
      });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Channel Profit Sharing</h1>
        <p className="text-sm text-slate-500">
          Manage profit percentages for your Local seller and Online friend, view your retained owner
          profit, and log payouts
        </p>
      </div>

      <Toast toast={toast} onClose={() => setToast(null)} />

      {/* Top Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Total Business Net Profit"
          value={formatPKR(metrics.netProfit)}
          subtitle={`General overhead: ${formatPKR(sharing.generalExpenses)}`}
          icon={BadgeDollarSign}
          accent={metrics.netProfit >= 0 ? 'blue' : 'red'}
        />
        <StatCard
          title={`Local Partner Share (${sharing.localProfitPercent || 0}%)`}
          value={formatPKR(sharing.localPartnerEarned)}
          subtitle={`Paid: ${formatPKR(sharing.localPartnerPaid)} | Due: ${formatPKR(sharing.localPartnerBalance)}`}
          icon={UserCheck}
          accent="indigo"
        />
        <StatCard
          title={`Online Partner Share (${sharing.onlineProfitPercent || 0}%)`}
          value={formatPKR(sharing.onlinePartnerEarned)}
          subtitle={`Paid: ${formatPKR(sharing.onlinePartnerPaid)} | Due: ${formatPKR(sharing.onlinePartnerBalance)}`}
          icon={UserCheck}
          accent="amber"
        />
        <StatCard
          title="Your Owner Net Profit"
          value={formatPKR(sharing.ownerNetProfit)}
          subtitle="Total profit after both partner shares"
          icon={BadgeDollarSign}
          accent={(sharing.ownerNetProfit || 0) >= 0 ? 'emerald' : 'red'}
        />
      </div>

      {/* Percentage Settings + Record Payout */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Configure Percentages */}
        <form
          onSubmit={handleSaveSettings}
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4"
        >
          <div className="flex items-center gap-2">
            <Percent className="h-4 w-4 text-blue-600" />
            <h2 className="text-sm font-semibold text-slate-900">Profit Share Percentages</h2>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Profit Calculation Basis
              </label>
              <select
                value={settingsForm.profitShareMode}
                onChange={(e) =>
                  setSettingsForm({ ...settingsForm, profitShareMode: e.target.value })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="channel_net">
                  Each Partner Gets % of Their Own Channel Net Profit (Recommended)
                </option>
                <option value="total_net">
                  Each Partner Gets % of Total Business Net Profit
                </option>
              </select>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Local Seller Profit %
                </label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="any"
                  required
                  value={settingsForm.localProfitPercent}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, localProfitPercent: e.target.value })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Online Friend Profit %
                </label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="any"
                  required
                  value={settingsForm.onlineProfitPercent}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, onlineProfitPercent: e.target.value })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={savingSettings}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            {savingSettings ? 'Saving...' : 'Save Percentages'}
          </button>
        </form>

        {/* Record Partner Payout */}
        <form
          onSubmit={handleAddPayout}
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4"
        >
          <h2 className="text-sm font-semibold text-slate-900">Record Profit Share Payout</h2>
          <p className="text-xs text-slate-500">
            Log actual PKR handed over to your Local seller or Online friend (deducts from Cash
            Balance).
          </p>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">Payout Date *</label>
              <input
                type="date"
                required
                value={payoutForm.date}
                onChange={(e) => setPayoutForm({ ...payoutForm, date: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">Partner Channel *</label>
              <select
                value={payoutForm.channel}
                onChange={(e) => setPayoutForm({ ...payoutForm, channel: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="local">
                  Local Seller (Due: {formatPKR(sharing.localPartnerBalance)})
                </option>
                <option value="online">
                  Online Friend (Due: {formatPKR(sharing.onlinePartnerBalance)})
                </option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">Amount Paid (PKR) *</label>
              <input
                type="number"
                min="1"
                step="any"
                required
                value={payoutForm.amount}
                onChange={(e) => setPayoutForm({ ...payoutForm, amount: e.target.value })}
                placeholder="5000"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">Notes (Optional)</label>
              <input
                type="text"
                value={payoutForm.notes}
                onChange={(e) => setPayoutForm({ ...payoutForm, notes: e.target.value })}
                placeholder="November profit settlement"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submittingPayout}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            {submittingPayout ? 'Recording...' : 'Record Payout'}
          </button>
        </form>
      </div>

      {/* Channel Profit Breakdown Table */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-slate-900">Channel-Wise Profit Breakdown</h2>
        <p className="text-xs text-slate-500">
          Mode:{' '}
          <strong>
            {sharing.profitShareMode === 'total_net'
              ? 'Percentage of Total Business Net Profit'
              : 'Percentage of Each Channel’s Own Net Profit'}
          </strong>
        </p>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                <th className="pb-2.5 font-medium">Channel</th>
                <th className="pb-2.5 font-medium">Sale Profit</th>
                <th className="pb-2.5 font-medium">Expenses & Loss</th>
                <th className="pb-2.5 font-medium">Channel Net Profit</th>
                <th className="pb-2.5 font-medium">Share %</th>
                <th className="pb-2.5 font-medium">Partner Earned</th>
                <th className="pb-2.5 font-medium">Paid</th>
                <th className="pb-2.5 text-right font-medium">Remaining Due</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              <tr>
                <td className="py-3 font-semibold text-indigo-700">Local (Home Seller)</td>
                <td className="py-3">{formatPKR(sharing.localSaleProfit)}</td>
                <td className="py-3 text-red-600">
                  {formatPKR((sharing.localExpenses || 0) + (sharing.localStockLoss || 0))}
                </td>
                <td className="py-3 font-semibold text-slate-900">
                  {formatPKR(sharing.localNetProfit)}
                </td>
                <td className="py-3">{sharing.localProfitPercent || 0}%</td>
                <td className="py-3 font-semibold text-slate-900">
                  {formatPKR(sharing.localPartnerEarned)}
                </td>
                <td className="py-3 text-emerald-700">{formatPKR(sharing.localPartnerPaid)}</td>
                <td className="py-3 text-right font-bold text-amber-700">
                  {formatPKR(sharing.localPartnerBalance)}
                </td>
              </tr>

              <tr>
                <td className="py-3 font-semibold text-amber-700">Online (Shopify Friend)</td>
                <td className="py-3">{formatPKR(sharing.onlineSaleProfit)}</td>
                <td className="py-3 text-red-600">
                  {formatPKR((sharing.onlineExpenses || 0) + (sharing.onlineStockLoss || 0))}
                </td>
                <td className="py-3 font-semibold text-slate-900">
                  {formatPKR(sharing.onlineNetProfit)}
                </td>
                <td className="py-3">{sharing.onlineProfitPercent || 0}%</td>
                <td className="py-3 font-semibold text-slate-900">
                  {formatPKR(sharing.onlinePartnerEarned)}
                </td>
                <td className="py-3 text-emerald-700">{formatPKR(sharing.onlinePartnerPaid)}</td>
                <td className="py-3 text-right font-bold text-amber-700">
                  {formatPKR(sharing.onlinePartnerBalance)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Payout History Table */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-slate-900">Partner Payout History</h2>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={channelFilter}
              onChange={(e) => setChannelFilter(e.target.value)}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="all">All Partners</option>
              <option value="local">Local Seller</option>
              <option value="online">Online Friend</option>
            </select>

            <div className="relative">
              <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search notes..."
                className="rounded-lg border border-slate-300 pl-8 pr-2.5 py-1.5 text-xs"
              />
            </div>

            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
            />
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          {loading ? (
            <p className="py-6 text-center text-sm text-slate-400">Loading payouts...</p>
          ) : payouts.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-400">
              No profit share payouts recorded yet.
            </p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <th className="pb-2.5 font-medium">Date</th>
                  <th className="pb-2.5 font-medium">Partner</th>
                  <th className="pb-2.5 font-medium">Amount Paid</th>
                  <th className="pb-2.5 font-medium">Notes</th>
                  <th className="pb-2.5 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payouts.map((pay) => (
                  <tr key={pay._id} className="hover:bg-slate-50">
                    <td className="py-3 whitespace-nowrap text-xs text-slate-600">
                      {formatDate(pay.date)}
                    </td>
                    <td className="py-3 whitespace-nowrap">
                      <span
                        className={`rounded-md px-2 py-0.5 text-xs font-semibold ${
                          pay.channel === 'local'
                            ? 'bg-indigo-50 text-indigo-700'
                            : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {pay.channel === 'local' ? 'Local Seller' : 'Online Friend'}
                      </span>
                    </td>
                    <td className="py-3 whitespace-nowrap font-semibold text-red-600">
                      {formatPKR(pay.amount)}
                    </td>
                    <td className="py-3 text-xs text-slate-600">{pay.notes || '—'}</td>
                    <td className="py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(pay)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        title="Delete payout"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Payout Record"
        message={
          deleteTarget
            ? `Delete this ${deleteTarget.channel} payout of ${formatPKR(
                deleteTarget.amount
              )}? Cash balance and partner due amount will recalculate.`
            : ''
        }
        onConfirm={handleDeletePayout}
        onCancel={() => setDeleteTarget(null)}
        loading={deleting}
      />
    </div>
  );
}