import express from 'express';
import CashTransaction from '../models/CashTransaction.js';
import Purchase from '../models/Purchase.js';
import Sale from '../models/Sale.js';
import Expense from '../models/Expense.js';
import PartnerPayout from '../models/PartnerPayout.js';
import { recalculateBusinessState } from '../utils/ledgerEngine.js';

const router = express.Router();

// GET /api/cash
router.get('/', async (req, res, next) => {
  try {
    const { type, search, startDate, endDate } = req.query;
    const { state } = await recalculateBusinessState();

    const [cashTxns, purchases, sales, expenses, payouts] = await Promise.all([
      CashTransaction.find().lean(),
      Purchase.find({ paymentMade: { $gt: 0 } }).lean(),
      Sale.find({ $or: [{ amountReceived: { $gt: 0 } }, { deliveryCharge: { $gt: 0 } }] }).lean(),
      Expense.find({ paymentStatus: 'paid', amount: { $gt: 0 } }).lean(),
      PartnerPayout.find({ amount: { $gt: 0 } }).lean(),
    ]);

    let history = [
      ...cashTxns.map((c) => ({
        id: c._id,
        sourceId: c._id,
        deletable: true,
        date: c.date,
        category: c.type,
        direction: c.type === 'other_cash_out' ? 'out' : 'in',
        amount: c.amount,
        description: c.notes || c.type.replace(/_/g, ' ').toUpperCase(),
      })),
      ...purchases.map((p) => ({
        id: `pur-${p._id}`,
        sourceId: p._id,
        deletable: false,
        date: p.purchaseDate,
        category: 'purchase_payment',
        direction: 'out',
        amount: p.paymentMade,
        description: `Purchase (${p.quantity} suits)${p.supplierName ? ` — ${p.supplierName}` : ''}`,
      })),
      ...sales
        .filter((s) => s.amountReceived > 0)
        .map((s) => ({
          id: `sale-in-${s._id}`,
          sourceId: s._id,
          deletable: false,
          date: s.saleDate,
          category: `${s.channel}_sale_receipt`,
          direction: 'in',
          amount: s.amountReceived,
          description: `${s.channel === 'local' ? 'Local' : 'Online'} sale receipt (${s.quantitySold} suits)`,
        })),
      ...sales
        .filter((s) => (s.deliveryCharge || 0) > 0)
        .map((s) => ({
          id: `sale-del-${s._id}`,
          sourceId: s._id,
          deletable: false,
          date: s.saleDate,
          category: 'delivery_charge',
          direction: 'out',
          amount: s.deliveryCharge,
          description: `Courier delivery fee (${s.channel} sale of ${s.quantitySold} suits)`,
        })),
      ...expenses.map((e) => ({
        id: `exp-${e._id}`,
        sourceId: e._id,
        deletable: false,
        date: e.date,
        category: 'business_expense',
        direction: 'out',
        amount: e.amount,
        description: `Expense: ${e.title} (${e.channel})`,
      })),
      ...payouts.map((pay) => ({
        id: `pay-${pay._id}`,
        sourceId: pay._id,
        deletable: false,
        date: pay.date,
        category: 'partner_payout',
        direction: 'out',
        amount: pay.amount,
        description: `Profit share payout (${pay.channel === 'local' ? 'Local' : 'Online'})${
          pay.notes ? ` — ${pay.notes}` : ''
        }`,
      })),
    ];

    if (type && type !== 'all') {
      history = history.filter((item) => item.category === type);
    }
    if (search) {
      const q = search.toLowerCase();
      history = history.filter((item) => item.description.toLowerCase().includes(q));
    }
    if (startDate) {
      const start = new Date(startDate).getTime();
      history = history.filter((item) => new Date(item.date).getTime() >= start);
    }
    if (endDate) {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      history = history.filter((item) => new Date(item.date).getTime() <= end.getTime());
    }

    history.sort((a, b) => new Date(b.date) - new Date(a.date));

    res.json({
      initialCash: state.initialCash,
      currentCash: state.currentCash,
      history,
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/cash
router.post('/', async (req, res, next) => {
  try {
    const { date, type, amount, notes = '' } = req.body;
    const amt = Number(amount);

    if (!date || !['initial_investment', 'other_cash_in', 'other_cash_out'].includes(type) || amt <= 0) {
      return res.status(400).json({ message: 'Valid date, cash type, and positive amount are required' });
    }

    const entry = await CashTransaction.create({
      date,
      type,
      amount: amt,
      notes,
    });

    const ledger = await recalculateBusinessState();
    res.status(201).json({ entry, ...ledger });
  } catch (error) {
    next(error);
  }
});

// DELETE /api/cash/:id
router.delete('/:id', async (req, res, next) => {
  try {
    const entry = await CashTransaction.findById(req.params.id);
    if (!entry) {
      return res.status(404).json({ message: 'Cash transaction not found' });
    }

    await entry.deleteOne();
    const ledger = await recalculateBusinessState();
    res.json({ message: 'Cash entry deleted', ...ledger });
  } catch (error) {
    next(error);
  }
});

export default router;