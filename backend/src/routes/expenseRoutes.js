import express from 'express';
import Expense from '../models/Expense.js';
import { recalculateBusinessState } from '../utils/ledgerEngine.js';

const router = express.Router();

// GET /api/expenses
router.get('/', async (req, res, next) => {
  try {
    const { channel, paymentStatus, search, startDate, endDate } = req.query;
    const filter = {};

    if (channel && channel !== 'all') filter.channel = channel;
    if (paymentStatus && paymentStatus !== 'all') filter.paymentStatus = paymentStatus;
    if (search) {
      filter.$or = [
        { title: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } },
      ];
    }

    if (startDate || endDate) {
      filter.date = {};
      if (startDate) filter.date.$gte = new Date(startDate);
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        filter.date.$lte = end;
      }
    }

    const expenses = await Expense.find(filter).sort({ date: -1, createdAt: -1 });
    res.json(expenses);
  } catch (error) {
    next(error);
  }
});

// POST /api/expenses
router.post('/', async (req, res, next) => {
  try {
    const {
      date,
      title,
      amount,
      channel = 'general',
      paymentStatus = 'paid',
      description = '',
    } = req.body;

    const amt = Number(amount);
    if (!date || !title?.trim() || amt <= 0) {
      return res.status(400).json({ message: 'Date, expense title, and positive amount are required' });
    }

    const expense = await Expense.create({
      date,
      title: title.trim(),
      amount: amt,
      channel,
      paymentStatus,
      description,
    });

    const ledger = await recalculateBusinessState();
    res.status(201).json({ expense, ...ledger });
  } catch (error) {
    next(error);
  }
});

// PATCH /api/expenses/:id
router.patch('/:id', async (req, res, next) => {
  try {
    const expense = await Expense.findById(req.params.id);
    if (!expense) {
      return res.status(404).json({ message: 'Expense not found' });
    }

    if (req.body.paymentStatus) expense.paymentStatus = req.body.paymentStatus;
    if (req.body.title) expense.title = req.body.title.trim();
    if (req.body.amount !== undefined) expense.amount = Number(req.body.amount);
    if (req.body.channel) expense.channel = req.body.channel;
    if (req.body.description !== undefined) expense.description = req.body.description;

    await expense.save();
    const ledger = await recalculateBusinessState();
    res.json({ expense, ...ledger });
  } catch (error) {
    next(error);
  }
});

// DELETE /api/expenses/:id
router.delete('/:id', async (req, res, next) => {
  try {
    const expense = await Expense.findById(req.params.id);
    if (!expense) {
      return res.status(404).json({ message: 'Expense not found' });
    }

    await expense.deleteOne();
    const ledger = await recalculateBusinessState();
    res.json({ message: 'Expense deleted', ...ledger });
  } catch (error) {
    next(error);
  }
});

export default router;