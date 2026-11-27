import { useEffect, useState } from 'react';
import { Plus, Search, Trash2, Wallet, ArrowDownLeft, ArrowUpRight } from 'lucide-react';
import api from '../api/axios';
import StatCard from '../components/StatCard';
import Toast from '../components/Toast';
import ConfirmModal from '../components/ConfirmModal';
import { formatDate, formatPKR, todayInputDate } from '../utils/formatters';

const CATEGORY_LABELS = {
  initial_investment: 'Initial Investment',
  other_cash_in: 'Other Cash In',
  other_cash_out: 'Other Cash Out',
  purchase_payment: 'Purchase Payment',
  local_sale_receipt: 'Local Sale Receipt',
  online_sale_receipt: 'Online Sale Receipt',
  delivery_charge: 'Delivery Fee',
  business_expense: 'Business Expense',
  partner_payout: 'Profit Share Payout',
};

export default function CashPage() {
  const [cashData, setCashData] = useState({ initialCash: 0, currentCash: 0, history: [] });
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState(null);

  const [typeFilter, setTypeFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const [form, setForm] = useState({
    date: todayInputDate(),
    type: 'initial_investment',
    amount: '',
    notes: '',
  });

  const fetchCash = async () => {
    setLoading(true);
    try {
      const params = {};
      if (typeFilter !== 'all') params.type = typeFilter;
      if (search) params.search = search;
      if (startDate) params.startDate = startDate;
      if (endDate) params.endDate = endDate;

      const res = await api.get('/cash', { params });
      setCashData(res.data);
    } catch (err) {
      setToast({
        type: 'error',
        message: err.response?.data?.message || 'Failed to load cash ledger',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCash();
  }, [typeFilter, search, startDate, endDate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setToast(null);

    try {
      await api.post('/cash', {
        date: form.date,
        type: form.type,
        amount: Number(form.amount),
        notes: form.notes,
      });
      setToast({ type: 'success', message: 'Cash entry recorded.' });
      setForm({
        date: todayInputDate(),
        type: 'other_cash_in',
        amount: '',
        notes: '',
      });
      fetchCash();
    } catch (err) {
      setToast({
        type: 'error',
        message: err.response?.data?.message || 'Failed to save cash entry',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/cash/${deleteTarget.sourceId}`);
      setToast({ type: 'success', message: 'Cash entry deleted.' });
      setDeleteTarget(null);
      fetchCash();
    } catch (err) {
      setToast({
        type: 'error',
        message: err.response?.data?.message || 'Failed to delete cash entry',
      });
    } finally {
      setDeleting(false);
    }
  };

  const totalIn = cashData.history
    .filter((h) => h.direction === 'in')
    .reduce((sum, h) => sum + h.amount, 0);

  const totalOut = cashData.history
    .filter((h) => h.direction === 'out')
    .reduce((sum, h) => sum + h.amount, 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Cash Management</h1>
        <p className="text-sm text-slate-500">
          Running PKR cash balance reflecting actual money received and paid
        </p>
      </div>

      <Toast toast={toast} onClose={() => setToast(null)} />

      {/* Cash Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Current Cash Balance"
          value={formatPKR(cashData.currentCash)}
          icon={Wallet}
          accent={cashData.currentCash >= 0 ? 'emerald' : 'red'}
        />
        <StatCard
          title="Initial Investment"
          value={formatPKR(cashData.initialCash)}
          accent="blue"
        />
        <StatCard
          title="Total Inflows (Filtered)"
          value={formatPKR(totalIn)}
          icon={ArrowDownLeft}
          accent="emerald"
        />
        <StatCard
          title="Total Outflows (Filtered)"
          value={formatPKR(totalOut)}
          icon={ArrowUpRight}
          accent="red"
        />
      </div>

      {/* Add Manual Cash Form */}
      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4"
      >
        <h2 className="text-sm font-semibold text-slate-900">Record Manual Cash Entry</h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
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
            <label className="block text-xs font-medium text-slate-700">Entry Type *</label>
            <select
              value={form.type}
              onChange={(e) => setForm({ ...form, type: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="initial_investment">Initial Investment (+)</option>
              <option value="other_cash_in">Other Cash Received (+)</option>
              <option value="other_cash_out">Other Cash Paid / Withdrawal (-)</option>
            </select>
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
              placeholder="50000"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">Notes (Optional)</label>
            <input
              type="text"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Starting capital, owner draw, etc."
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
            {submitting ? 'Saving...' : 'Add Cash Entry'}
          </button>
        </div>
      </form>

      {/* Unified Cash History */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-slate-900">Complete Cash History</h2>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="all">All Cash Movements</option>
              <option value="initial_investment">Initial Investment</option>
              <option value="purchase_payment">Purchase Payments</option>
              <option value="local_sale_receipt">Local Sale Receipts</option>
              <option value="online_sale_receipt">Online Sale Receipts</option>
              <option value="delivery_charge">Delivery Fees</option>
              <option value="business_expense">Business Expenses</option>
              <option value="partner_payout">Profit Share Payouts</option>
              <option value="other_cash_in">Other Cash In</option>
              <option value="other_cash_out">Other Cash Out</option>
            </select>

            <div className="relative">
              <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search description..."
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
            <p className="py-6 text-center text-sm text-slate-400">Loading cash history...</p>
          ) : cashData.history.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-400">No cash movements found.</p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <th className="pb-2.5 font-medium">Date</th>
                  <th className="pb-2.5 font-medium">Category</th>
                  <th className="pb-2.5 font-medium">Description</th>
                  <th className="pb-2.5 text-right font-medium">Amount</th>
                  <th className="pb-2.5 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {cashData.history.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50">
                    <td className="py-3 whitespace-nowrap text-xs text-slate-600">
                      {formatDate(item.date)}
                    </td>
                    <td className="py-3 whitespace-nowrap">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                        {CATEGORY_LABELS[item.category] || item.category}
                      </span>
                    </td>
                    <td className="py-3 text-xs text-slate-800">{item.description}</td>
                    <td
                      className={`py-3 text-right whitespace-nowrap font-semibold text-xs ${
                        item.direction === 'in' ? 'text-emerald-600' : 'text-red-600'
                      }`}
                    >
                      {item.direction === 'in' ? '+' : '-'}
                      {formatPKR(item.amount)}
                    </td>
                    <td className="py-3 text-right">
                      {item.deletable ? (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(item)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                          title="Delete manual cash entry"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      ) : (
                        <span className="text-[11px] text-slate-400">Linked</span>
                      )}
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
        title="Delete Manual Cash Entry"
        message={
          deleteTarget
            ? `Delete this ${CATEGORY_LABELS[deleteTarget.category] || 'cash'} entry of ${formatPKR(
                deleteTarget.amount
              )}?`
            : ''
        }
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
        loading={deleting}
      />
    </div>
  );
}