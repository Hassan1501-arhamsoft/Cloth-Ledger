import { useEffect, useMemo, useState } from 'react';
import { Plus, Search, Trash2, X, CheckCircle2, Banknote } from 'lucide-react';
import api from '../api/axios';
import Toast from '../components/Toast';
import ConfirmModal from '../components/ConfirmModal';
import { formatDate, formatPKR, todayInputDate } from '../utils/formatters';

const CATEGORIES = ['Winter', 'Summer', 'Bed Sheet', 'All-Season', 'Festive', 'General'];

const createEmptySaleItem = () => ({
  suitName: '',
  category: 'Winter',
  quantity: '1',
  sellingPricePerSuit: '',
});

export default function SalesPage() {
  const [sales, setSales] = useState([]);
  const [ledgerState, setLedgerState] = useState({
    localStock: 0,
    onlineStock: 0,
    weightedAvgCost: 0,
  });
  const [knownNames, setKnownNames] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  // Filters
  const [channelFilter, setChannelFilter] = useState('all');
  const [fulfillmentFilter, setFulfillmentFilter] = useState('all');
  const [paymentFilter, setPaymentFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Sale Header State
  const [header, setHeader] = useState({
    saleDate: todayInputDate(),
    channel: 'local',
    amountReceived: '',
    deliveryCharge: '0',
    fulfillmentStatus: 'fulfilled',
    notes: '',
  });

  // Dynamic Sale Items
  const [items, setItems] = useState([createEmptySaleItem()]);

  const fetchSalesAndStock = async () => {
    setLoading(true);
    try {
      const params = {};
      if (channelFilter !== 'all') params.channel = channelFilter;
      if (fulfillmentFilter !== 'all') params.fulfillmentStatus = fulfillmentFilter;
      if (paymentFilter !== 'all') params.paymentStatus = paymentFilter;
      if (search) params.search = search;
      if (startDate) params.startDate = startDate;
      if (endDate) params.endDate = endDate;

      const [salesRes, dashRes, purchasesRes] = await Promise.all([
        api.get('/sales', { params }),
        api.get('/dashboard'),
        api.get('/purchases'),
      ]);

      setSales(salesRes.data);
      setLedgerState(dashRes.data.state || {});

      const nameSet = new Set();
      (purchasesRes.data || []).forEach((p) =>
        (p.items || []).forEach((it) => it.suitName && nameSet.add(it.suitName))
      );
      (salesRes.data || []).forEach((s) =>
        (s.items || []).forEach((it) => it.suitName && nameSet.add(it.suitName))
      );
      setKnownNames(Array.from(nameSet));
    } catch (err) {
      setToast({
        type: 'error',
        message: err.response?.data?.message || 'Failed to load sales data',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSalesAndStock();
  }, [channelFilter, fulfillmentFilter, paymentFilter, search, startDate, endDate]);

  // Live Order Calculations
  const totalQty = items.reduce((sum, row) => sum + (Number(row.quantity) || 0), 0);
  const totalSaleAmount = items.reduce(
    (sum, row) => sum + (Number(row.quantity) || 0) * (Number(row.sellingPricePerSuit) || 0),
    0
  );
  const received = Number(header.amountReceived) || 0;
  const delivery = Number(header.deliveryCharge) || 0;
  const remainingAmount = Math.max(0, totalSaleAmount - received);
  const wac = ledgerState.weightedAvgCost || 0;

  const estSaleProfit = useMemo(() => {
    if (header.fulfillmentStatus !== 'fulfilled' || totalQty <= 0) return 0;
    return Number((totalSaleAmount - totalQty * wac - delivery).toFixed(2));
  }, [header.fulfillmentStatus, totalQty, totalSaleAmount, wac, delivery]);

  const updateItemField = (index, field, value) => {
    setItems((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, [field]: value } : row))
    );
  };

  const addItemRow = () => {
    setItems((prev) => [...prev, createEmptySaleItem()]);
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
      await api.post('/sales', {
        saleDate: header.saleDate,
        channel: header.channel,
        amountReceived: Number(header.amountReceived) || 0,
        deliveryCharge: Number(header.deliveryCharge) || 0,
        fulfillmentStatus: header.fulfillmentStatus,
        notes: header.notes,
        items: items.map((row) => ({
          suitName: row.suitName.trim(),
          category: row.category,
          quantity: Number(row.quantity),
          sellingPricePerSuit: Number(row.sellingPricePerSuit),
        })),
      });

      setToast({
        type: 'success',
        message: `Sale recorded (${items.length} ${
          items.length === 1 ? 'item' : 'items'
        }, ${totalQty} total pieces).`,
      });

      setHeader({
        saleDate: todayInputDate(),
        channel: header.channel,
        amountReceived: '',
        deliveryCharge: '0',
        fulfillmentStatus: 'fulfilled',
        notes: '',
      });
      setItems([createEmptySaleItem()]);
      fetchSalesAndStock();
    } catch (err) {
      setToast({
        type: 'error',
        message: err.response?.data?.message || 'Failed to save sale',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleMarkFulfilled = async (sale) => {
    try {
      await api.patch(`/sales/${sale._id}`, { fulfillmentStatus: 'fulfilled' });
      setToast({ type: 'success', message: 'Sale marked as fulfilled and stock deducted.' });
      fetchSalesAndStock();
    } catch (err) {
      setToast({
        type: 'error',
        message: err.response?.data?.message || 'Failed to fulfill sale',
      });
    }
  };

  const handleReceiveFullPayment = async (sale) => {
    try {
      await api.patch(`/sales/${sale._id}`, { amountReceived: sale.totalSaleAmount });
      setToast({ type: 'success', message: 'Full payment recorded and cash updated.' });
      fetchSalesAndStock();
    } catch (err) {
      setToast({
        type: 'error',
        message: err.response?.data?.message || 'Failed to update payment',
      });
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/sales/${deleteTarget._id}`);
      setToast({ type: 'success', message: 'Sale deleted and stock/cash recalculated.' });
      setDeleteTarget(null);
      fetchSalesAndStock();
    } catch (err) {
      setToast({
        type: 'error',
        message: err.response?.data?.message || 'Failed to delete sale',
      });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Sales Ledger (Local & Online)</h1>
          <p className="text-sm text-slate-500">
            Record multi-item orders with individual prices, partial payments, and fulfillment
            deductions
          </p>
        </div>

        <div className="flex flex-wrap gap-2 text-xs font-semibold">
          <span className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-slate-700">
            Local Stock: {ledgerState.localStock || 0}
          </span>
          <span className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-slate-700">
            Online Stock: {ledgerState.onlineStock || 0}
          </span>
          <span className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-slate-700">
            Avg Cost: {formatPKR(wac)}
          </span>
        </div>
      </div>

      <Toast toast={toast} onClose={() => setToast(null)} />

      {/* Autocomplete list of purchased & sold items */}
      <datalist id="sale-item-suggestions">
        {knownNames.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>

      {/* Multi-Item Sale Form */}
      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-5"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Record New Sale</h2>
          <button
            type="button"
            onClick={addItemRow}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Sale Item
          </button>
        </div>

        {/* Sale Header Fields */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="block text-xs font-medium text-slate-700">Sale Date *</label>
            <input
              type="date"
              required
              value={header.saleDate}
              onChange={(e) => setHeader({ ...header, saleDate: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">Sales Channel *</label>
            <select
              value={header.channel}
              onChange={(e) => setHeader({ ...header, channel: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="local">
                Local (Home Seller — {ledgerState.localStock || 0} avail)
              </option>
              <option value="online">
                Online (Shopify Friend — {ledgerState.onlineStock || 0} avail)
              </option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">Fulfillment Status *</label>
            <select
              value={header.fulfillmentStatus}
              onChange={(e) => setHeader({ ...header, fulfillmentStatus: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="fulfilled">Fulfilled (Deduct Stock Now)</option>
              <option value="pending">Pending Order (Hold Stock)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Delivery Charge Paid (PKR)
            </label>
            <input
              type="number"
              min="0"
              step="any"
              value={header.deliveryCharge}
              onChange={(e) => setHeader({ ...header, deliveryCharge: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label className="block text-xs font-medium text-slate-700">
                Cash Received (PKR) *
              </label>
              {totalSaleAmount > 0 && (
                <button
                  type="button"
                  onClick={() => setHeader({ ...header, amountReceived: String(totalSaleAmount) })}
                  className="text-[11px] font-medium text-blue-600 hover:underline"
                >
                  Receive Full
                </button>
              )}
            </div>
            <input
              type="number"
              min="0"
              step="any"
              required
              value={header.amountReceived}
              onChange={(e) => setHeader({ ...header, amountReceived: e.target.value })}
              placeholder="Actual PKR received"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        {/* Dynamic Sale Items List */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Items in This Sale ({items.length})
            </span>
          </div>

          {items.map((row, index) => {
            const rowQty = Number(row.quantity) || 0;
            const rowPrice = Number(row.sellingPricePerSuit) || 0;
            const rowSubtotal = rowQty * rowPrice;
            const rowEstProfit = rowQty > 0 ? rowSubtotal - rowQty * wac : 0;

            return (
              <div
                key={index}
                className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5"
              >
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12 items-end">
                  <div className="lg:col-span-4">
                    <label className="block text-xs font-medium text-slate-700">
                      Item / Suit Name *
                    </label>
                    <input
                      type="text"
                      list="sale-item-suggestions"
                      required
                      value={row.suitName}
                      onChange={(e) => updateItemField(index, 'suitName', e.target.value)}
                      placeholder="e.g., Winter Suit, Summer Suit, Bed Sheet"
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                  </div>

                  <div className="lg:col-span-3">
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
                      placeholder="1"
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                  </div>

                  <div className="lg:col-span-2">
                    <label className="block text-xs font-medium text-slate-700">
                      Selling Price (PKR) *
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      required
                      value={row.sellingPricePerSuit}
                      onChange={(e) =>
                        updateItemField(index, 'sellingPricePerSuit', e.target.value)
                      }
                      placeholder="5000"
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                  </div>

                  <div className="lg:col-span-1 flex justify-end">
                    <button
                      type="button"
                      disabled={items.length <= 1}
                      onClick={() => removeItemRow(index)}
                      className="rounded-lg border border-slate-200 bg-white p-2 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-30"
                      title="Remove sale item"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap gap-4 text-[11px] text-slate-500">
                  <span>
                    Row Subtotal: <strong className="text-slate-800">{formatPKR(rowSubtotal)}</strong>
                  </span>
                  {rowQty > 0 && rowPrice > 0 && (
                    <span>
                      Est. Row Margin (before delivery):{' '}
                      <strong
                        className={rowEstProfit >= 0 ? 'text-emerald-700' : 'text-red-600'}
                      >
                        {formatPKR(rowEstProfit)}
                      </strong>
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Notes */}
        <div>
          <label className="block text-xs font-medium text-slate-700">Notes (Optional)</label>
          <input
            type="text"
            value={header.notes}
            onChange={(e) => setHeader({ ...header, notes: e.target.value })}
            placeholder="Customer name, Shopify order #, COD tracking, etc."
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        {/* Live Calculation Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs">
          <div className="flex flex-wrap gap-5">
            <span>
              Total Pieces: <strong className="text-slate-900">{totalQty}</strong>
            </span>
            <span>
              Total Sale: <strong className="text-slate-900">{formatPKR(totalSaleAmount)}</strong>
            </span>
            <span>
              Remaining:{' '}
              <strong className={remainingAmount > 0 ? 'text-amber-700' : 'text-slate-900'}>
                {formatPKR(remainingAmount)}
              </strong>
            </span>
            <span>
              Est. Sale Profit:{' '}
              <strong
                className={
                  header.fulfillmentStatus !== 'fulfilled'
                    ? 'text-slate-500'
                    : estSaleProfit >= 0
                    ? 'text-emerald-700'
                    : 'text-red-600'
                }
              >
                {header.fulfillmentStatus === 'fulfilled'
                  ? formatPKR(estSaleProfit)
                  : 'PKR 0 (Pending)'}
              </strong>
            </span>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            {submitting ? 'Saving...' : 'Save Sale'}
          </button>
        </div>
      </form>

      {/* Filters & Sales History Table */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'all', label: 'All Sales' },
              { id: 'local', label: 'Local Channel' },
              { id: 'online', label: 'Online Channel' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setChannelFilter(tab.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  channelFilter === tab.id
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={fulfillmentFilter}
              onChange={(e) => setFulfillmentFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            >
              <option value="all">All Fulfillment</option>
              <option value="fulfilled">Fulfilled</option>
              <option value="pending">Pending</option>
            </select>

            <select
              value={paymentFilter}
              onChange={(e) => setPaymentFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            >
              <option value="all">All Payments</option>
              <option value="paid">Paid</option>
              <option value="partial">Partial</option>
              <option value="unpaid">Unpaid</option>
            </select>

            <div className="relative">
              <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search item, category, notes..."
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
            <p className="py-6 text-center text-sm text-slate-400">Loading sales...</p>
          ) : sales.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-400">No sale records found.</p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <th className="pb-2.5 font-medium">Date & Channel</th>
                  <th className="pb-2.5 font-medium">Sold Items & Prices</th>
                  <th className="pb-2.5 font-medium">Total & Payment</th>
                  <th className="pb-2.5 font-medium">Status</th>
                  <th className="pb-2.5 font-medium">Sale Profit</th>
                  <th className="pb-2.5 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sales.map((s) => (
                  <tr key={s._id} className="hover:bg-slate-50 align-top">
                    <td className="py-3 whitespace-nowrap text-xs">
                      <p className="font-semibold text-slate-900">{formatDate(s.saleDate)}</p>
                      <span
                        className={`mt-1 inline-block rounded px-2 py-0.5 text-[11px] font-semibold ${
                          s.channel === 'local'
                            ? 'bg-indigo-50 text-indigo-700'
                            : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {s.channel === 'local' ? 'Local' : 'Online'}
                      </span>
                      {s.notes && <p className="text-slate-400 mt-1">{s.notes}</p>}
                    </td>

                    <td className="py-3 text-xs space-y-1.5">
                      {s.items && s.items.length > 0 ? (
                        s.items.map((item, idx) => (
                          <div
                            key={idx}
                            className="flex flex-wrap items-center gap-1.5 rounded bg-slate-100/80 px-2 py-1"
                          >
                            <span className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                              {item.category}
                            </span>
                            <span className="font-semibold text-slate-900">{item.suitName}</span>
                            <span className="text-slate-600">
                              — {item.quantity} × {formatPKR(item.sellingPricePerSuit)}
                            </span>
                          </div>
                        ))
                      ) : (
                        <p className="text-slate-700">
                          {s.quantitySold} pieces @ {formatPKR(s.sellingPricePerSuit)}
                        </p>
                      )}
                      {(s.deliveryCharge || 0) > 0 && (
                        <p className="text-[11px] text-slate-500">
                          Delivery Fee: {formatPKR(s.deliveryCharge)}
                        </p>
                      )}
                    </td>

                    <td className="py-3 whitespace-nowrap text-xs">
                      <p className="font-semibold text-slate-900">
                        {formatPKR(s.totalSaleAmount)} ({s.quantitySold} pcs)
                      </p>
                      <p className="text-emerald-700">Received: {formatPKR(s.amountReceived)}</p>
                      {s.remainingAmount > 0 && (
                        <p className="font-semibold text-amber-700">
                          Due: {formatPKR(s.remainingAmount)}
                        </p>
                      )}
                    </td>

                    <td className="py-3 whitespace-nowrap text-xs space-y-1">
                      <div>
                        <span
                          className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                            s.fulfillmentStatus === 'fulfilled'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-slate-200 text-slate-700'
                          }`}
                        >
                          {s.fulfillmentStatus.toUpperCase()}
                        </span>
                      </div>
                      <div>
                        <span
                          className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                            s.paymentStatus === 'paid'
                              ? 'bg-blue-50 text-blue-700'
                              : s.paymentStatus === 'partial'
                              ? 'bg-amber-50 text-amber-700'
                              : 'bg-red-50 text-red-700'
                          }`}
                        >
                          {s.paymentStatus.toUpperCase()}
                        </span>
                      </div>
                    </td>

                    <td className="py-3 whitespace-nowrap text-xs font-semibold">
                      {s.fulfillmentStatus === 'fulfilled' ? (
                        <span className={s.saleProfit >= 0 ? 'text-emerald-700' : 'text-red-600'}>
                          {formatPKR(s.saleProfit)}
                        </span>
                      ) : (
                        <span className="text-slate-400">Pending</span>
                      )}
                    </td>

                    <td className="py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {s.fulfillmentStatus === 'pending' && (
                          <button
                            type="button"
                            onClick={() => handleMarkFulfilled(s)}
                            className="rounded-lg p-1.5 text-emerald-600 hover:bg-emerald-50"
                            title="Mark Fulfilled & Deduct Stock"
                          >
                            <CheckCircle2 className="h-4 w-4" />
                          </button>
                        )}
                        {s.remainingAmount > 0 && (
                          <button
                            type="button"
                            onClick={() => handleReceiveFullPayment(s)}
                            className="rounded-lg p-1.5 text-blue-600 hover:bg-blue-50"
                            title="Mark Full Payment Received"
                          >
                            <Banknote className="h-4 w-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(s)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                          title="Delete sale"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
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
        title="Delete Sale Record"
        message={
          deleteTarget
            ? `Delete this ${deleteTarget.channel} sale of ${deleteTarget.quantitySold} pieces (${formatPKR(
                deleteTarget.totalSaleAmount
              )})? Stock, cash, and profit will recalculate.`
            : ''
        }
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
        loading={deleting}
      />
    </div>
  );
}