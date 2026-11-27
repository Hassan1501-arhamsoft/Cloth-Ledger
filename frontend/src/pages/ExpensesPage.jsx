import { useEffect, useState } from 'react';
import { Plus, Search, Trash2, CheckCircle } from 'lucide-react';
import api from '../api/axios';
import Toast from '../components/Toast';
import ConfirmModal from '../components/ConfirmModal';
import { formatDate, formatPKR, todayInputDate } from '../utils/formatters';

export default function ExpensesPage() {
  const [expenses, setExpenses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState(null);

  const [channelFilter, setChannelFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const [form, setForm] = useState({
    date: todayInputDate(),
    title: '',
    amount: '',
    channel: 'general',
    paymentStatus: 'paid',
    description: '',
  });

  const fetchExpenses = async () => {
    setLoading(true);
    try {
      const params = {};
      if (channelFilter !== 'all') params.channel = channelFilter;
      if (statusFilter !== 'all') params.paymentStatus = statusFilter;
      if (search) params.search = search;
      if (startDate) params.startDate = startDate;
      if (endDate) params.endDate = endDate;

      const res = await api.get('/expenses', { params });
      setExpenses(res.data);
    } catch (err) {
      setToast({
        type: 'error',
        message: err.response?.data?.message || 'Failed to load expenses',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchExpenses();
  }, [channelFilter, statusFilter, search, startDate, endDate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setToast(null);

    try {
      await api.post('/expenses', {
        ...form,
        amount: Number(form.amount),
      });
      setToast({ type: 'success', message: 'Expense recorded.' });
      setForm({
        date: todayInputDate(),
        title: '',
        amount: '',
        channel: 'general',
        paymentStatus: 'paid',
        description: '',
      });
      fetchExpenses();
    } catch (err) {
      setToast({
        type: 'error',
        message: err.response?.data?.message || 'Failed to save expense',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleMarkPaid = async (expense) => {
    try {
      await api.patch(`/expenses/${expense._id}`, { paymentStatus: 'paid' });
      setToast({ type: 'success', message: `Marked "${expense.title}" as paid.` });
      fetchExpenses();
    } catch (err) {
      setToast({
        type: 'error',
        message: err.response?.data?.message || 'Failed to update expense',
      });
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/expenses/${deleteTarget._id}`);
      setToast({ type: 'success', message: 'Expense deleted.' });
      setDeleteTarget(null);
      fetchExpenses();
    } catch (err) {
      setToast({
        type: 'error',
        message: err.response?.data?.message || 'Failed to delete expense',
      });
    } finally {
      setDeleting(false);
    }
  };

  const totalFiltered = expenses.reduce((sum, e) => sum + e.amount, 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Business Expenses</h1>
        <p className="text-sm text-slate-500">
          Track packaging, ads, local seller costs, and general overhead in PKR
        </p>
      </div>

      <Toast toast={toast} onClose={() => setToast(null)} />

      {/* Add Expense Form */}
      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4"
      >
        <h2 className="text-sm font-semibold text-slate-900">Record New Expense</h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="block text-xs font-medium text-slate-700">Date *</label>
            <input
              type="date"
              required
              value={form.date}
              onChange={(e) => setForm({ ...form, date: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Expense Name / Category *
            </label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="e.g., Packaging flyers, Facebook ads, Petrol"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">Amount (PKR) *</label>
            <input
              type="number"
              min="1"
              step="any"
              required
              value={form.amount}
              onChange={(e) => setForm({ ...form, amount: e.target.value })}
              placeholder="1500"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">Channel *</label>
            <select
              value={form.channel}
              onChange={(e) => setForm({ ...form, channel: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="general">General Business</option>
              <option value="local">Local Channel</option>
              <option value="online">Online Channel</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">Payment Status *</label>
            <select
              value={form.paymentStatus}
              onChange={(e) => setForm({ ...form, paymentStatus: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="paid">Paid (Deduct from Cash)</option>
              <option value="unpaid">Unpaid (Keep Cash for Now)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Description (Optional)
            </label>
            <input
              type="text"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Extra details"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            {submitting ? 'Saving...' : 'Save Expense'}
          </button>
        </div>
      </form>

      {/* Filter & Table */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Expense Records</h2>
            <p className="text-xs text-slate-500">
              Showing total: <strong>{formatPKR(totalFiltered)}</strong>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={channelFilter}
              onChange={(e) => setChannelFilter(e.target.value)}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="all">All Channels</option>
              <option value="general">General</option>
              <option value="local">Local</option>
              <option value="online">Online</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="all">All Status</option>
              <option value="paid">Paid</option>
              <option value="unpaid">Unpaid</option>
            </select>

            <div className="relative">
              <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search expense..."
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
            <p className="py-6 text-center text-sm text-slate-400">Loading expenses...</p>
          ) : expenses.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-400">No expense records found.</p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <th className="pb-2.5 font-medium">Date</th>
                  <th className="pb-2.5 font-medium">Expense</th>
                  <th className="pb-2.5 font-medium">Channel</th>
                  <th className="pb-2.5 font-medium">Status</th>
                  <th className="pb-2.5 font-medium">Amount</th>
                  <th className="pb-2.5 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {expenses.map((exp) => (
                  <tr key={exp._id} className="hover:bg-slate-50">
                    <td className="py-3 whitespace-nowrap text-xs text-slate-600">
                      {formatDate(exp.date)}
                    </td>
                    <td className="py-3">
                      <p className="font-medium text-slate-900">{exp.title}</p>
                      {exp.description && (
                        <p className="text-xs text-slate-500">{exp.description}</p>
                      )}
                    </td>
                    <td className="py-3 whitespace-nowrap text-xs uppercase font-medium text-slate-600">
                      {exp.channel}
                    </td>
                    <td className="py-3 whitespace-nowrap">
                      <span
                        className={`rounded-md px-2 py-0.5 text-xs font-medium ${
                          exp.paymentStatus === 'paid'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {exp.paymentStatus}
                      </span>
                    </td>
                    <td className="py-3 whitespace-nowrap font-semibold text-slate-900">
                      {formatPKR(exp.amount)}
                    </td>
                    <td className="py-3 text-right whitespace-nowrap">
                      {exp.paymentStatus === 'unpaid' && (
                        <button
                          type="button"
                          onClick={() => handleMarkPaid(exp)}
                          className="mr-1 inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-100"
                          title="Mark as paid"
                        >
                          <CheckCircle className="h-3.5 w-3.5" />
                          Pay
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(exp)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        title="Delete expense"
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
        title="Delete Expense"
        message={
          deleteTarget
            ? `Delete expense "${deleteTarget.title}" (${formatPKR(deleteTarget.amount)})?`
            : ''
        }
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
        loading={deleting}
      />
    </div>
  );
}