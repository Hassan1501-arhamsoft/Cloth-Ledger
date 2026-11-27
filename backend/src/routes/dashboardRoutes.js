import express from 'express';
import Purchase from '../models/Purchase.js';
import Sale from '../models/Sale.js';
import Expense from '../models/Expense.js';
import CashTransaction from '../models/CashTransaction.js';
import StockMovement from '../models/StockMovement.js';
import PartnerPayout from '../models/PartnerPayout.js';
import { recalculateBusinessState } from '../utils/ledgerEngine.js';

const router = express.Router();

// GET /api/dashboard
router.get('/', async (req, res, next) => {
  try {
    const { state, metrics } = await recalculateBusinessState();

    const [purchases, sales, expenses, cashTxns, stockMoves, payouts] = await Promise.all([
      Purchase.find().sort({ purchaseDate: -1, createdAt: -1 }).limit(5).lean(),
      Sale.find().sort({ saleDate: -1, createdAt: -1 }).limit(5).lean(),
      Expense.find().sort({ date: -1, createdAt: -1 }).limit(5).lean(),
      CashTransaction.find().sort({ date: -1, createdAt: -1 }).limit(5).lean(),
      StockMovement.find().sort({ date: -1, createdAt: -1 }).limit(5).lean(),
      PartnerPayout.find().sort({ date: -1, createdAt: -1 }).limit(5).lean(),
    ]);

    const recentTransactions = [
      ...purchases.map((p) => ({
        id: p._id,
        type: 'Purchase',
        date: p.purchaseDate,
        title: `${p.quantity} suits${p.supplierName ? ` from ${p.supplierName}` : ''}`,
        detail: `Local: ${p.localQty} | Online: ${p.onlineQty}`,
        amount: p.totalPurchaseCost,
        cashEffect: -p.paymentMade,
      })),
      ...sales.map((s) => ({
        id: s._id,
        type: `Sale (${s.channel === 'local' ? 'Local' : 'Online'})`,
        date: s.saleDate,
        title:
          s.items && s.items.length > 0
            ? s.items.map((it) => `${it.quantity}x ${it.suitName}`).join(', ')
            : `${s.quantitySold} items @ PKR ${s.sellingPricePerSuit.toLocaleString()}`,
        detail: `${s.fulfillmentStatus.toUpperCase()} • Profit: PKR ${s.saleProfit.toLocaleString()}`,
        amount: s.totalSaleAmount,
        cashEffect: s.amountReceived - (s.deliveryCharge || 0),
      })),
      ...expenses.map((e) => ({
        id: e._id,
        type: 'Expense',
        date: e.date,
        title: e.title,
        detail: `${e.channel.toUpperCase()} • ${e.paymentStatus.toUpperCase()}`,
        amount: e.amount,
        cashEffect: e.paymentStatus === 'paid' ? -e.amount : 0,
      })),
      ...cashTxns.map((c) => ({
        id: c._id,
        type: 'Cash Entry',
        date: c.date,
        title: c.type.replace(/_/g, ' ').toUpperCase(),
        detail: c.notes || 'Manual cash record',
        amount: c.amount,
        cashEffect: c.type === 'other_cash_out' ? -c.amount : c.amount,
      })),
      ...stockMoves.map((m) => ({
        id: m._id,
        type: m.type === 'transfer' ? 'Stock Transfer' : 'Stock Adjustment',
        date: m.date,
        title:
          m.type === 'transfer'
            ? `Moved ${m.quantity} suits (${m.fromChannel} to ${m.toChannel})`
            : `${m.quantity > 0 ? '+' : ''}${m.quantity} suits (${m.channel})`,
        detail: m.reason || 'Inventory update',
        amount: m.lossAmount || 0,
        cashEffect: 0,
      })),
      ...payouts.map((pay) => ({
        id: pay._id,
        type: 'Profit Payout',
        date: pay.date,
        title: `${pay.channel === 'local' ? 'Local' : 'Online'} partner profit payout`,
        detail: pay.notes || 'Profit share settlement',
        amount: pay.amount,
        cashEffect: -pay.amount,
      })),
    ]
      .sort((a, b) => new Date(b.date) - new Date(a.date))
      .slice(0, 10);

    res.json({ state, metrics, recentTransactions });
  } catch (error) {
    next(error);
  }
});

export default router;