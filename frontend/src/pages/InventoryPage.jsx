import { useEffect, useState } from 'react';
import { ArrowLeftRight, SlidersHorizontal, Trash2 } from 'lucide-react';
import api from '../api/axios';
import StatCard from '../components/StatCard';
import Toast from '../components/Toast';
import ConfirmModal from '../components/ConfirmModal';
import { formatDate, formatPKR, todayInputDate } from '../utils/formatters';

export default function InventoryPage() {
  const [state, setState] = useState({});
  const [metrics, setMetrics] = useState({});
  const [movements, setMovements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);

  const [typeFilter, setTypeFilter] = useState('all');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  // Transfer Form
  const [transferForm, setTransferForm] = useState({
    date: todayInputDate(),
    fromChannel: 'local',
    quantity: '',
    reason: '',
  });
  const [transferring, setTransferring] = useState(false);

  // Adjustment Form
  const [adjustForm, setAdjustForm] = useState({
    date: todayInputDate(),
    channel: 'local',
    quantity: '',
    reason: '',
  });
  const [adjusting, setAdjusting] = useState(false);

  const fetchInventory = async () => {
    setLoading(true);
    try {
      const params = {};
      if (typeFilter !== 'all') params.type = typeFilter;
      const res = await api.get('/inventory', { params });
      setState(res.data.state || {});
      setMetrics(res.data.metrics || {});
      setMovements(res.data.movements || []);
    } catch (err) {
      setToast({
        type: 'error',
        message: err.response?.data?.message || 'Failed to load inventory',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchInventory();
  }, [typeFilter]);

  const handleTransfer = async (e) => {
    e.preventDefault();
    setTransferring(true);
    setToast(null);
    const toChannel = transferForm.fromChannel === 'local' ? 'online' : 'local';

    try {
      await api.post('/inventory/transfer', {
        date: transferForm.date,
        fromChannel: transferForm.fromChannel,
        toChannel,
        quantity: Number(transferForm.quantity),
        reason: transferForm.reason,
      });
      setToast({
        type: 'success',
        message: `Moved ${transferForm.quantity} suits from ${transferForm.fromChannel} to ${toChannel}.`,
      });
      setTransferForm({
        date: todayInputDate(),
        fromChannel: 'local',
        quantity: '',
        reason: '',
      });
      fetchInventory();
    } catch (err) {
      setToast({
        type: 'error',
        message: err.response?.data?.message || 'Transfer failed',
      });
    } finally {
      setTransferring(false);
    }
  };

  const handleAdjust = async (e) => {
    e.preventDefault();
    setAdjusting(true);
    setToast(null);

    try {
      await api.post('/inventory/adjust', {
        date: adjustForm.date,
        channel: adjustForm.channel,
        quantity: Number(adjustForm.quantity),
        reason: adjustForm.reason,
      });
      setToast({ type: 'success', message: 'Manual stock adjustment recorded.' });
      setAdjustForm({
        date: todayInputDate(),
        channel: 'local',
        quantity: '',
        reason: '',
      });
      fetchInventory();
    } catch (err) {
      setToast({
        type: 'error',
        message: err.response?.data?.message || 'Adjustment failed',
      });
    } finally {
      setAdjusting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/inventory/movements/${deleteTarget._id}`);
      setToast({ type: 'success', message: 'Stock movement deleted and counts restored.' });
      setDeleteTarget(null);
      fetchInventory();
    } catch (err) {
      setToast({
        type: 'error',
        message: err.response?.data?.message || 'Failed to delete movement',
      });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Inventory & Stock Allocation</h1>
        <p className="text-sm text-slate-500">
          Monitor Local vs Online suit quantities, transfer stock, or log count adjustments
        </p>
      </div>

      <Toast toast={toast} onClose={() => setToast(null)} />

      {/* Stock Overview Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard title="Total Purchased" value={`${state.totalPurchasedQty || 0} suits`} />
        <StatCard title="Total Sold (Fulfilled)" value={`${state.totalSoldQty || 0} suits`} />
        <StatCard
          title="Local Available"
          value={`${state.localStock || 0} suits`}
          accent="indigo"
        />
        <StatCard
          title="Online Available"
          value={`${state.onlineStock || 0} suits`}
          accent="amber"
        />
        <StatCard
          title="Total Available"
          value={`${metrics.totalAvailableStock || 0} suits`}
          subtitle={`Value: ${formatPKR(metrics.inventoryValue)}`}
          accent="blue"
        />
      </div>

      {/* Transfer & Manual Adjustment Forms */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Transfer Form */}
        <form
          onSubmit={handleTransfer}
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4"
        >
          <div className="flex items-center gap-2">
            <ArrowLeftRight className="h-4 w-4 text-blue-600" />
            <h2 className="text-sm font-semibold text-slate-900">
              Transfer Stock (Local ↔ Online)
            </h2>
          </div>
          <p className="text-xs text-slate-500">
            Shifts suits between your local seller and Shopify store without changing total stock.
          </p>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">Date *</label>
              <input
                type="date"
                required
                value={transferForm.date}
                onChange={(e) => setTransferForm({ ...transferForm, date: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">Direction *</label>
              <select
                value={transferForm.fromChannel}
                onChange={(e) => setTransferForm({ ...transferForm, fromChannel: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="local">Local → Online</option>
                <option value="online">Online → Local</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">Quantity (Suits) *</label>
              <input
                type="number"
                min="1"
                required
                value={transferForm.quantity}
                onChange={(e) => setTransferForm({ ...transferForm, quantity: e.target.value })}
                placeholder="5"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">Reason (Optional)</label>
              <input
                type="text"
                value={transferForm.reason}
                onChange={(e) => setTransferForm({ ...transferForm, reason: e.target.value })}
                placeholder="Restocking Shopify friend"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={transferring}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {transferring ? 'Moving...' : 'Transfer Suits'}
          </button>
        </form>

        {/* Manual Stock Adjustment Form */}
        <form
          onSubmit={handleAdjust}
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4"
        >
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-amber-600" />
            <h2 className="text-sm font-semibold text-slate-900">Manual Stock Adjustment</h2>
          </div>
          <p className="text-xs text-slate-500">
            Use a negative number (e.g., <strong>-1</strong>) for damaged/lost suits, or positive (e.g.,{' '}
            <strong>+2</strong>) for physical count corrections.
          </p>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">Date *</label>
              <input
                type="date"
                required
                value={adjustForm.date}
                onChange={(e) => setAdjustForm({ ...adjustForm, date: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">Channel *</label>
              <select
                value={adjustForm.channel}
                onChange={(e) => setAdjustForm({ ...adjustForm, channel: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="local">Local Stock</option>
                <option value="online">Online Stock</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Adjustment (+/- Suits) *
              </label>
              <input
                type="number"
                required
                value={adjustForm.quantity}
                onChange={(e) => setAdjustForm({ ...adjustForm, quantity: e.target.value })}
                placeholder="-1 or 2"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">Reason *</label>
              <input
                type="text"
                required
                value={adjustForm.reason}
                onChange={(e) => setAdjustForm({ ...adjustForm, reason: e.target.value })}
                placeholder="Damaged suit / physical count"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={adjusting}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {adjusting ? 'Saving...' : 'Apply Adjustment'}
          </button>
        </form>
      </div>

      {/* Movement History */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Stock Movement History</h2>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs bg-white"
          >
            <option value="all">All Movements</option>
            <option value="transfer">Transfers Only</option>
            <option value="adjustment">Adjustments Only</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          {loading ? (
            <p className="py-6 text-center text-sm text-slate-400">Loading movements...</p>
          ) : movements.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-400">
              No transfers or manual adjustments recorded yet.
            </p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <th className="pb-2.5 font-medium">Date</th>
                  <th className="pb-2.5 font-medium">Type</th>
                  <th className="pb-2.5 font-medium">Movement Details</th>
                  <th className="pb-2.5 font-medium">Loss Value</th>
                  <th className="pb-2.5 font-medium">Reason</th>
                  <th className="pb-2.5 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {movements.map((m) => (
                  <tr key={m._id} className="hover:bg-slate-50">
                    <td className="py-3 whitespace-nowrap text-xs text-slate-600">
                      {formatDate(m.date)}
                    </td>
                    <td className="py-3 whitespace-nowrap">
                      <span
                        className={`rounded-md px-2 py-0.5 text-xs font-medium ${
                          m.type === 'transfer'
                            ? 'bg-blue-50 text-blue-700'
                            : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {m.type === 'transfer' ? 'Transfer' : 'Adjustment'}
                      </span>
                    </td>
                    <td className="py-3 whitespace-nowrap font-medium text-slate-900 text-xs">
                      {m.type === 'transfer'
                        ? `${m.quantity} suits: ${m.fromChannel.toUpperCase()} → ${m.toChannel.toUpperCase()}`
                        : `${m.quantity > 0 ? `+${m.quantity}` : m.quantity} suits (${m.channel.toUpperCase()})`}
                    </td>
                    <td className="py-3 whitespace-nowrap text-xs text-red-600 font-medium">
                      {m.lossAmount > 0 ? formatPKR(m.lossAmount) : '—'}
                    </td>
                    <td className="py-3 text-xs text-slate-600">{m.reason || '—'}</td>
                    <td className="py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(m)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        title="Delete movement"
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
        title="Delete Stock Movement"
        message="Delete this transfer/adjustment? Stock counts will automatically revert."
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
        loading={deleting}
      />
    </div>
  );
}