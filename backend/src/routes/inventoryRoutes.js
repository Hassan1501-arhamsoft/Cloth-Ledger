import express from 'express';
import BusinessState from '../models/BusinessState.js';
import StockMovement from '../models/StockMovement.js';
import { recalculateBusinessState } from '../utils/ledgerEngine.js';

const router = express.Router();

// GET /api/inventory
router.get('/', async (req, res, next) => {
  try {
    const { type, startDate, endDate } = req.query;
    const { state, metrics } = await recalculateBusinessState();

    const filter = {};
    if (type && type !== 'all') filter.type = type;
    if (startDate || endDate) {
      filter.date = {};
      if (startDate) filter.date.$gte = new Date(startDate);
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        filter.date.$lte = end;
      }
    }

    const movements = await StockMovement.find(filter).sort({ date: -1, createdAt: -1 });
    res.json({ state, metrics, movements });
  } catch (error) {
    next(error);
  }
});

// POST /api/inventory/transfer
router.post('/transfer', async (req, res, next) => {
  try {
    const { date, fromChannel, toChannel, quantity, reason = '' } = req.body;
    const qty = Number(quantity);

    if (!date || !['local', 'online'].includes(fromChannel) || !['local', 'online'].includes(toChannel)) {
      return res.status(400).json({ message: 'Valid date and channels are required' });
    }
    if (fromChannel === toChannel) {
      return res.status(400).json({ message: 'Source and destination channels must be different' });
    }
    if (qty <= 0) {
      return res.status(400).json({ message: 'Transfer quantity must be greater than 0' });
    }

    const state = await BusinessState.findOne({ key: 'PRIMARY_LEDGER' });
    const available = fromChannel === 'local' ? state?.localStock || 0 : state?.onlineStock || 0;
    if (available < qty) {
      return res.status(400).json({
        message: `Insufficient ${fromChannel} stock to transfer. Available: ${available} suits`,
      });
    }

    const movement = await StockMovement.create({
      date,
      type: 'transfer',
      fromChannel,
      toChannel,
      quantity: qty,
      reason,
    });

    const ledger = await recalculateBusinessState();
    res.status(201).json({ movement, ...ledger });
  } catch (error) {
    next(error);
  }
});

// POST /api/inventory/adjust
router.post('/adjust', async (req, res, next) => {
  try {
    const { date, channel, quantity, reason = '' } = req.body;
    const qty = Number(quantity);

    if (!date || !['local', 'online'].includes(channel) || !qty || qty === 0) {
      return res.status(400).json({
        message: 'Valid date, channel, and non-zero adjustment quantity are required',
      });
    }

    const state = await BusinessState.findOne({ key: 'PRIMARY_LEDGER' });
    const available = channel === 'local' ? state?.localStock || 0 : state?.onlineStock || 0;
    if (available + qty < 0) {
      return res.status(400).json({
        message: `Adjustment would make ${channel} stock negative. Available: ${available} suits`,
      });
    }

    const created = await StockMovement.create({
      date,
      type: 'adjustment',
      channel,
      quantity: qty,
      reason,
    });

    const ledger = await recalculateBusinessState();
    const movement = await StockMovement.findById(created._id);
    res.status(201).json({ movement, ...ledger });
  } catch (error) {
    next(error);
  }
});

// DELETE /api/inventory/movements/:id
router.delete('/movements/:id', async (req, res, next) => {
  try {
    const movement = await StockMovement.findById(req.params.id);
    if (!movement) {
      return res.status(404).json({ message: 'Stock movement not found' });
    }

    const currentState = await BusinessState.findOne({ key: 'PRIMARY_LEDGER' });
    if (currentState) {
      if (movement.type === 'transfer') {
        const destAvailable =
          movement.toChannel === 'local' ? currentState.localStock : currentState.onlineStock;
        if (destAvailable < movement.quantity) {
          return res.status(400).json({
            message: `Cannot delete transfer because transferred suits in ${movement.toChannel} have already been sold`,
          });
        }
      } else if (movement.type === 'adjustment' && movement.quantity > 0) {
        const channelAvailable =
          movement.channel === 'local' ? currentState.localStock : currentState.onlineStock;
        if (channelAvailable < movement.quantity) {
          return res.status(400).json({
            message: `Cannot delete positive adjustment because added suits in ${movement.channel} have already been sold`,
          });
        }
      }
    }

    await movement.deleteOne();
    const ledger = await recalculateBusinessState();
    res.json({ message: 'Stock movement deleted', ...ledger });
  } catch (error) {
    next(error);
  }
});

export default router;