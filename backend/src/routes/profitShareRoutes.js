import express from 'express';
import BusinessState from '../models/BusinessState.js';
import PartnerPayout from '../models/PartnerPayout.js';
import { recalculateBusinessState } from '../utils/ledgerEngine.js';

const router = express.Router();

// GET /api/profit-share
router.get('/', async (req, res, next) => {
  try {
    const { channel, search, startDate, endDate } = req.query;
    const { state, metrics } = await recalculateBusinessState();

    const filter = {};
    if (channel && channel !== 'all') filter.channel = channel;
    if (search) filter.notes = { $regex: search, $options: 'i' };

    if (startDate || endDate) {
      filter.date = {};
      if (startDate) filter.date.$gte = new Date(startDate);
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        filter.date.$lte = end;
      }
    }

    const payouts = await PartnerPayout.find(filter).sort({ date: -1, createdAt: -1 });
    res.json({
      state,
      metrics,
      profitSharing: metrics.profitSharing,
      payouts,
    });
  } catch (error) {
    next(error);
  }
});

// PUT /api/profit-share/settings
router.put('/settings', async (req, res, next) => {
  try {
    const localPct = Number(req.body.localProfitPercent);
    const onlinePct = Number(req.body.onlineProfitPercent);
    const mode = req.body.profitShareMode || 'channel_net';

    if (
      Number.isNaN(localPct) ||
      Number.isNaN(onlinePct) ||
      localPct < 0 ||
      localPct > 100 ||
      onlinePct < 0 ||
      onlinePct > 100
    ) {
      return res.status(400).json({ message: 'Profit percentages must be between 0 and 100' });
    }

    if (!['channel_net', 'total_net'].includes(mode)) {
      return res.status(400).json({ message: 'Invalid profit calculation mode' });
    }

    if (mode === 'total_net' && localPct + onlinePct > 100) {
      return res.status(400).json({
        message: 'In Total Net Profit mode, Local % + Online % cannot exceed 100%',
      });
    }

    await BusinessState.findOneAndUpdate(
      { key: 'PRIMARY_LEDGER' },
      {
        localProfitPercent: localPct,
        onlineProfitPercent: onlinePct,
        profitShareMode: mode,
      },
      { upsert: true }
    );

    const ledger = await recalculateBusinessState();
    res.json({
      message: 'Profit share settings updated',
      ...ledger,
      profitSharing: ledger.metrics.profitSharing,
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/profit-share/payouts
router.post('/payouts', async (req, res, next) => {
  try {
    const { date, channel, amount, notes = '' } = req.body;
    const amt = Number(amount);

    if (!date || !['local', 'online'].includes(channel) || amt <= 0) {
      return res
        .status(400)
        .json({ message: 'Valid date, channel (local/online), and positive amount are required' });
    }

    const payout = await PartnerPayout.create({
      date,
      channel,
      amount: amt,
      notes,
    });

    const ledger = await recalculateBusinessState();
    res.status(201).json({
      payout,
      ...ledger,
      profitSharing: ledger.metrics.profitSharing,
    });
  } catch (error) {
    next(error);
  }
});

// DELETE /api/profit-share/payouts/:id
router.delete('/payouts/:id', async (req, res, next) => {
  try {
    const payout = await PartnerPayout.findById(req.params.id);
    if (!payout) {
      return res.status(404).json({ message: 'Payout record not found' });
    }

    await payout.deleteOne();
    const ledger = await recalculateBusinessState();
    res.json({
      message: 'Payout deleted',
      ...ledger,
      profitSharing: ledger.metrics.profitSharing,
    });
  } catch (error) {
    next(error);
  }
});

export default router;