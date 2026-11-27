import { useEffect, useMemo, useState } from 'react';
import { Plus, Search, Trash2, X } from 'lucide-react';
import api from '../api/axios';
import Toast from '../components/Toast';
import ConfirmModal from '../components/ConfirmModal';
import { formatDate, formatPKR, todayInputDate } from '../utils/formatters';

const CATEGORIES = ['Winter', 'Summer', 'Bed Sheet', 'All-Season', 'Festive', 'General'];

const createEmptyItem = () => ({
  suitName: '',
  category: 'Winter',
  quantity: '',
  costPerSuit: '',
  localQty: '',
  onlineQty: '',
});

export default function PurchasesPage() {
  const [purchases, setPurchases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  // Filters
  const [search, setSearch] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Bill Header State
  const [header, setHeader] = useState({
    purchaseDate: todayInputDate(),
    supplierName: '',
    travelExpense: '0',
    otherExpense: '0',
    paymentMade: '',
    notes: '',
  });

  // Dynamic Suit Rows
  const [items, setItems] = useState([createEmptyItem()]);

  const fetchPurchases = async () => {
    setLoading(true);
    try {
      const params = {};
      if (search) params.search = search;
      if (startDate) params.startDate = startDate;
      if (endDate) params.endDate = endDate;
      const res = await api.get('/purchases', { params });
      setPurchases(res.data);
    } catch (err) {
      setToast({
        type: 'error',
        message: err.response?.data?.message || 'Failed to load purchases',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPurchases();
  }, [search, startDate, endDate]);

  // Collect previously used suit names for quick autocomplete
  const knownSuitNames = useMemo(() => {
    const names = new Set();
    purchases.forEach((p) => {
      (p.items || []).forEach((it) => {
        if (it.suitName) names.add(it.suitName);
      });
    });
    return Array.from(names);
  }, [purchases]);

  // Live batch math
  const totalQty = items.reduce((sum, row) => sum + (Number(row.quantity) || 0), 0);
  const itemsSubtotal = items.reduce(
    (sum, row) => sum + (Number(row.quantity) || 0) * (Number(row.costPerSuit) || 0),
    0
  );
  const totalLocalQty = items.reduce((sum, row) => sum + (Number(row.localQty) || 0), 0);
  const totalOnlineQty = items.reduce((sum, row) => sum + (Number(row.onlineQty) || 0), 0);

  const travel = Number(header.travelExpense) || 0;
  const other = Number(header.otherExpense) || 0;
  const extraTotal = travel + other;
  const extraPerSuit = totalQty > 0 ? extraTotal / totalQty : 0;
  const totalPurchaseCost = itemsSubtotal + extraTotal;
  const avgEffectiveCost = totalQty > 0 ? totalPurchaseCost / totalQty : 0;

  const updateItemField = (index, field, value) => {
    setItems((prev) =>
      prev.map((row, idx) => {
        if (idx !== index) return row;

        if (field === 'quantity') {
          if (value === '') {
            return { ...row, quantity: '', localQty: '', onlineQty: '' };
          }
          const num = Math.max(0, Number(value) || 0);
          const hadNoSplit = row.localQty === '' && row.onlineQty === '';
          const nextLocal = hadNoSplit ? num : Math.min(Number(row.localQty) || 0, num);
          const nextOnline = Math.max(0, num - nextLocal);
          return {
            ...row,
            quantity: value,
            localQty: String(nextLocal),
            onlineQty: String(nextOnline),
          };
        }

        if (field === 'localQty') {
          const rowQty = Number(row.quantity) || 0;
          const local = Math.max(0, Math.min(Number(value) || 0, rowQty));
          return {
            ...row,
            localQty: value,
            onlineQty: String(Math.max(0, rowQty - local)),
          };
        }

        if (field === 'onlineQty') {
          const rowQty = Number(row.quantity) || 0;
          const online = Math.max(0, Math.min(Number(value) || 0, rowQty));
          return {
            ...row,
            onlineQty: value,
            localQty: String(Math.max(0, rowQty - online)),
          };
        }

        return { ...row, [field]: value };
      })
    );
  };

  const addItemRow = () => {
    setItems((prev) => [...prev, createEmptyItem()]);
  };

  const removeItemRow = (index) => {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setToast(null);

    try {
      await api.post('/purchases', {
        purchaseDate: header.purchaseDate,
        supplierName: header.supplierName,
        travelExpense: Number(header.travelExpense) || 0,
        otherExpense: Number(header.otherExpense) || 0,
        paymentMade: Number(header.paymentMade) || 0,
        notes: header.notes,
        items: items.map((row) => ({
          suitName: row.suitName.trim(),
          category: row.category,
          quantity: Number(row.quantity),
          costPerSuit: Number(row.costPerSuit),
          localQty: Number(row.localQty) || 0,
          onlineQty: Number(row.onlineQty) || 0,
        })),
      });

      setToast({
        type: 'success',
        message: `Purchase recorded (${items.length} suit ${
          items.length === 1 ? 'variety' : 'varieties'
        }, ${totalQty} total suits).`,
      });

      setHeader({
        purchaseDate: todayInputDate(),
        supplierName: '',
        travelExpense: '0',
        otherExpense: '0',
        paymentMade: '',
        notes: '',
      });
      setItems([createEmptyItem()]);
      fetchPurchases();
    } catch (err) {
      setToast({
        type: 'error',
        message: err.response?.data?.message || 'Failed to save purchase',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/purchases/${deleteTarget._id}`);
      setToast({ type: 'success', message: 'Purchase deleted and balances recalculated.' });
      setDeleteTarget(null);
      fetchPurchases();
    } catch (err) {
      setToast({
        type: 'error',
        message: err.response?.data?.message || 'Cannot delete purchase',
      });
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Purchases & Stock Intake</h1>
        <p className="text-sm text-slate-500">
          Add multiple suit varieties, categories, and prices under one supplier purchase bill
        </p>
      </div>

      <Toast toast={toast} onClose={() => setToast(null)} />

      {/* Autocomplete suggestions for Suit Names */}
      <datalist id="known-suit-names">
        {knownSuitNames.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>

      {/* Multi-Item Purchase Form */}
      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-5"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Record New Purchase Bill</h2>
          <button
            type="button"
            onClick={addItemRow}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Suit Item
          </button>
        </div>

        {/* Bill Header Fields */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="block text-xs font-medium text-slate-700">Purchase Date *</label>
            <input
              type="date"
              required
              value={header.purchaseDate}
              onChange={(e) => setHeader({ ...header, purchaseDate: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Supplier Name (Optional)
            </label>
            <input
              type="text"
              value={header.supplierName}
              onChange={(e) => setHeader({ ...header, supplierName: e.target.value })}
              placeholder="e.g., Ali Cloth House"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Travel Expense (PKR)
            </label>
            <input
              type="number"
              min="0"
              step="any"
              value={header.travelExpense}
              onChange={(e) => setHeader({ ...header, travelExpense: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Other Expense (PKR)
            </label>
            <input
              type="number"
              min="0"
              step="any"
              value={header.otherExpense}
              onChange={(e) => setHeader({ ...header, otherExpense: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label className="block text-xs font-medium text-slate-700">
                Cash Paid Now (PKR) *
              </label>
              {totalPurchaseCost > 0 && (
                <button
                  type="button"
                  onClick={() => setHeader({ ...header, paymentMade: String(totalPurchaseCost) })}
                  className="text-[11px] font-medium text-blue-600 hover:underline"
                >
                  Pay Full
                </button>
              )}
            </div>
            <input
              type="number"
              min="0"
              step="any"
              required
              value={header.paymentMade}
              onChange={(e) => setHeader({ ...header, paymentMade: e.target.value })}
              placeholder="Actual PKR paid"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        {/* Dynamic Suit Items List */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Suits in This Purchase ({items.length})
            </span>
            {extraTotal > 0 && totalQty > 0 && (
              <span className="text-xs text-slate-500">
                Shared travel/other adds <strong>+{formatPKR(extraPerSuit)}</strong> per suit
              </span>
            )}
          </div>

          {items.map((row, index) => {
            const rowQty = Number(row.quantity) || 0;
            const rowCost = Number(row.costPerSuit) || 0;
            const rowSubtotal = rowQty * rowCost;
            const rowEffectiveUnit = rowQty > 0 ? rowCost + extraPerSuit : 0;

            return (
              <div
                key={index}
                className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 space-y-3"
              >
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12 items-end">
                  <div className="lg:col-span-3">
                    <label className="block text-xs font-medium text-slate-700">
                      Suit Name *
                    </label>
                    <input
                      type="text"
                      list="known-suit-names"
                      required
                      value={row.suitName}
                      onChange={(e) => updateItemField(index, 'suitName', e.target.value)}
                      placeholder="e.g., Winter Khaddar 3pc"
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                  </div>

                  <div className="lg:col-span-2">
                    <label className="block text-xs font-medium text-slate-700">Category *</label>
                    <select
                      value={row.category}
                      onChange={(e) => updateItemField(index, 'category', e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      {CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="lg:col-span-2">
                    <label className="block text-xs font-medium text-slate-700">Quantity *</label>
                    <input
                      type="number"
                      min="1"
                      required
                      value={row.quantity}
                      onChange={(e) => updateItemField(index, 'quantity', e.target.value)}
                      placeholder="10"
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                  </div>

                  <div className="lg:col-span-2">
                    <label className="block text-xs font-medium text-slate-700">
                      Cost / Suit (PKR) *
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      required
                      value={row.costPerSuit}
                      onChange={(e) => updateItemField(index, 'costPerSuit', e.target.value)}
                      placeholder="2800"
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                  </div>

                  <div className="lg:col-span-1">
                    <label className="block text-xs font-medium text-slate-700">Local *</label>
                    <input
                      type="number"
                      min="0"
                      max={rowQty || undefined}
                      required
                      value={row.localQty}
                      onChange={(e) => updateItemField(index, 'localQty', e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm"
                    />
                  </div>

                  <div className="lg:col-span-1">
                    <label className="block text-xs font-medium text-slate-700">Online *</label>
                    <input
                      type="number"
                      min="0"
                      max={rowQty || undefined}
                      required
                      value={row.onlineQty}
                      onChange={(e) => updateItemField(index, 'onlineQty', e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm"
                    />
                  </div>

                  <div className="lg:col-span-1 flex justify-end">
                    <button
                      type="button"
                      disabled={items.length <= 1}
                      onClick={() => removeItemRow(index)}
                      className="rounded-lg border border-slate-200 bg-white p-2 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-30"
                      title="Remove suit item"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap gap-4 text-[11px] text-slate-500">
                  <span>
                    Row Subtotal: <strong className="text-slate-800">{formatPKR(rowSubtotal)}</strong>
                  </span>
                  {rowQty > 0 && (
                    <span>
                      Landed Cost / Suit:{' '}
                      <strong className="text-blue-700">{formatPKR(rowEffectiveUnit)}</strong>
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Batch Notes */}
        <div>
          <label className="block text-xs font-medium text-slate-700">Batch Notes (Optional)</label>
          <input
            type="text"
            value={header.notes}
            onChange={(e) => setHeader({ ...header, notes: e.target.value })}
            placeholder="Invoice #, market visit notes, payment terms..."
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        {/* Live Calculation Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg bg-slate-50 border border-slate-200 px-4 py-3 text-xs">
          <div className="flex flex-wrap gap-5">
            <span>
              Total Suits: <strong className="text-slate-900">{totalQty}</strong>
            </span>
            <span>
              Suits Subtotal: <strong className="text-slate-900">{formatPKR(itemsSubtotal)}</strong>
            </span>
            <span>
              Total Bill (incl. Extra):{' '}
              <strong className="text-slate-900">{formatPKR(totalPurchaseCost)}</strong>
            </span>
            <span>
              Batch Avg / Suit:{' '}
              <strong className="text-blue-700">{formatPKR(avgEffectiveCost)}</strong>
            </span>
            <span>
              Total Split:{' '}
              <strong className="text-slate-900">
                {totalLocalQty} Local / {totalOnlineQty} Online
              </strong>
            </span>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            {submitting ? 'Saving...' : 'Save Purchase'}
          </button>
        </div>
      </form>

      {/* Search & Date Filter */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-slate-900">Purchase History</h2>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search suit, category, supplier..."
                className="rounded-lg border border-slate-300 pl-8 pr-3 py-1.5 text-sm"
              />
            </div>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
            />
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
            />
            {(search || startDate || endDate) && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setStartDate('');
                  setEndDate('');
                }}
                className="text-xs font-medium text-slate-600 hover:text-slate-900 px-2"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          {loading ? (
            <p className="py-6 text-center text-sm text-slate-400">Loading purchases...</p>
          ) : purchases.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-400">No purchase records found.</p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <th className="pb-2.5 font-medium">Date & Supplier</th>
                  <th className="pb-2.5 font-medium">Suit Varieties & Pricing</th>
                  <th className="pb-2.5 font-medium">Total Split</th>
                  <th className="pb-2.5 font-medium">Total Cost</th>
                  <th className="pb-2.5 font-medium">Cash Paid</th>
                  <th className="pb-2.5 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {purchases.map((p) => (
                  <tr key={p._id} className="hover:bg-slate-50 align-top">
                    <td className="py-3 whitespace-nowrap text-xs">
                      <p className="font-semibold text-slate-900">{formatDate(p.purchaseDate)}</p>
                      <p className="text-slate-600">{p.supplierName || 'General Supplier'}</p>
                      {p.notes && <p className="text-slate-400 mt-0.5">{p.notes}</p>}
                    </td>
                    <td className="py-3 text-xs space-y-1.5">
                      {p.items && p.items.length > 0 ? (
                        p.items.map((item, idx) => (
                          <div
                            key={idx}
                            className="flex flex-wrap items-center gap-1.5 rounded bg-slate-100/80 px-2 py-1"
                          >
                            <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 border border-slate-200">
                              {item.category}
                            </span>
                            <span className="font-semibold text-slate-900">{item.suitName}</span>
                            <span className="text-slate-600">
                              — {item.quantity} × {formatPKR(item.costPerSuit)}
                            </span>
                            <span className="text-slate-400">
                              ({item.localQty}L / {item.onlineQty}O)
                            </span>
                          </div>
                        ))
                      ) : (
                        <p className="text-slate-700">
                          {p.quantity} suits @ {formatPKR(p.costPerSuit)}
                        </p>
                      )}
                      <p className="text-[11px] text-slate-500">
                        Extra: {formatPKR((p.travelExpense || 0) + (p.otherExpense || 0))} • Batch
                        Avg: {formatPKR(p.effectiveCostPerSuit)}/suit
                      </p>
                    </td>
                    <td className="py-3 whitespace-nowrap text-xs">
                      <p className="font-semibold text-slate-900">{p.quantity} suits</p>
                      <p className="text-slate-500">
                        {p.localQty} Local • {p.onlineQty} Online
                      </p>
                    </td>
                    <td className="py-3 whitespace-nowrap font-semibold text-slate-900">
                      {formatPKR(p.totalPurchaseCost)}
                    </td>
                    <td className="py-3 whitespace-nowrap font-medium text-red-600">
                      {formatPKR(p.paymentMade)}
                    </td>
                    <td className="py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(p)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        title="Delete purchase"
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
        title="Delete Purchase Record"
        message={
          deleteTarget
            ? `Delete purchase of ${deleteTarget.quantity} suits (${formatPKR(
                deleteTarget.totalPurchaseCost
              )})? Stock and cash balances will recalculate.`
            : ''
        }
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
        loading={deleting}
      />
    </div>
  );
}