import express from 'express';
import Sale from '../models/Sale.js';
import BusinessState from '../models/BusinessState.js';
import { recalculateBusinessState } from '../utils/ledgerEngine.js';

const router = express.Router();

const resolvePaymentStatus = (received, total) => {
  if (received <= 0) return 'unpaid';
  if (received >= total) return 'paid';
  return 'partial';
};

// GET /api/sales
router.get('/', async (req, res, next) => {
  try {
    const { channel, fulfillmentStatus, paymentStatus, search, startDate, endDate } = req.query;
    const filter = {};

    if (channel && channel !== 'all') filter.channel = channel;
    if (fulfillmentStatus && fulfillmentStatus !== 'all') {
      filter.fulfillmentStatus = fulfillmentStatus;
    }
    if (paymentStatus && paymentStatus !== 'all') {
      filter.paymentStatus = paymentStatus;
    }

    if (search) {
      filter.$or = [
        { notes: { $regex: search, $options: 'i' } },
        { 'items.suitName': { $regex: search, $options: 'i' } },
        { 'items.category': { $regex: search, $options: 'i' } },
      ];
    }

    if (startDate || endDate) {
      filter.saleDate = {};
      if (startDate) filter.saleDate.$gte = new Date(startDate);
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        filter.saleDate.$lte = end;
      }
    }

    const sales = await Sale.find(filter).sort({ saleDate: -1, createdAt: -1 });
    res.json(sales);
  } catch (error) {
    next(error);
  }
});

// POST /api/sales
router.post('/', async (req, res, next) => {
  try {
    const {
      saleDate,
      channel,
      amountReceived,
      deliveryCharge = 0,
      fulfillmentStatus = 'fulfilled',
      notes = '',
      items,
    } = req.body;

    if (!saleDate || !['local', 'online'].includes(channel)) {
      return res.status(400).json({ message: 'Valid sale date and channel (local/online) are required' });
    }

    if (!['fulfilled', 'pending'].includes(fulfillmentStatus)) {
      return res.status(400).json({ message: 'Invalid fulfillment status' });
    }

    const received = Number(amountReceived) || 0;
    const delivery = Number(deliveryCharge) || 0;

    if (received < 0 || delivery < 0) {
      return res.status(400).json({ message: 'Received amount and delivery charge cannot be negative' });
    }

    let normalizedItems = [];

    if (Array.isArray(items) && items.length > 0) {
      for (let i = 0; i < items.length; i += 1) {
        const row = items[i];
        const suitName = String(row.suitName || '').trim();
        const category = String(row.category || 'General').trim() || 'General';
        const qty = Number(row.quantity);
        const unitPrice = Number(row.sellingPricePerSuit);

        if (!suitName) {
          return res.status(400).json({ message: `Row ${i + 1}: Item / suit name is required` });
        }
        if (!qty || qty <= 0 || Number.isNaN(unitPrice) || unitPrice < 0) {
          return res.status(400).json({
            message: `Row ${i + 1} (${suitName}): Valid quantity and selling price are required`,
          });
        }

        normalizedItems.push({
          suitName,
          category,
          quantity: qty,
          sellingPricePerSuit: unitPrice,
          subtotal: Number((qty * unitPrice).toFixed(2)),
        });
      }
    } else {
      // Fallback for legacy single-item payloads
      const qty = Number(req.body.quantitySold);
      const unitPrice = Number(req.body.sellingPricePerSuit);

      if (!qty || qty <= 0 || Number.isNaN(unitPrice) || unitPrice < 0) {
        return res.status(400).json({ message: 'Valid quantity sold and selling price are required' });
      }

      normalizedItems = [
        {
          suitName: notes.trim() || 'Standard Suit',
          category: 'General',
          quantity: qty,
          sellingPricePerSuit: unitPrice,
          subtotal: Number((qty * unitPrice).toFixed(2)),
        },
      ];
    }

    const quantitySold = normalizedItems.reduce((sum, item) => sum + item.quantity, 0);
    const totalSaleAmount = Number(
      normalizedItems.reduce((sum, item) => sum + item.subtotal, 0).toFixed(2)
    );
    const avgSellingPrice = Number((totalSaleAmount / quantitySold).toFixed(2));

    if (received > totalSaleAmount) {
      return res.status(400).json({
        message: `Cash received (PKR ${received}) cannot exceed total sale amount (PKR ${totalSaleAmount})`,
      });
    }

    if (fulfillmentStatus === 'fulfilled') {
      const currentState = await BusinessState.findOne({ key: 'PRIMARY_LEDGER' });
      const available =
        channel === 'local' ? currentState?.localStock || 0 : currentState?.onlineStock || 0;

      if (available < quantitySold) {
        return res.status(400).json({
          message: `Insufficient ${channel} stock. Available: ${available}, Requested: ${quantitySold}`,
        });
      }
    }

    const remainingAmount = Number((totalSaleAmount - received).toFixed(2));
    const paymentStatus = resolvePaymentStatus(received, totalSaleAmount);

    const sale = await Sale.create({
      saleDate,
      channel,
      items: normalizedItems,
      quantitySold,
      sellingPricePerSuit: avgSellingPrice,
      totalSaleAmount,
      amountReceived: received,
      remainingAmount,
      deliveryCharge: delivery,
      fulfillmentStatus,
      paymentStatus,
      notes,
    });

    const ledger = await recalculateBusinessState();
    res.status(201).json({ sale, ...ledger });
  } catch (error) {
    next(error);
  }
});

// PATCH /api/sales/:id (Update fulfillment or payment received)
router.patch('/:id', async (req, res, next) => {
  try {
    const sale = await Sale.findById(req.params.id);
    if (!sale) {
      return res.status(404).json({ message: 'Sale record not found' });
    }

    if (req.body.fulfillmentStatus && req.body.fulfillmentStatus !== sale.fulfillmentStatus) {
      if (!['fulfilled', 'pending'].includes(req.body.fulfillmentStatus)) {
        return res.status(400).json({ message: 'Invalid fulfillment status' });
      }

      if (req.body.fulfillmentStatus === 'fulfilled') {
        const currentState = await BusinessState.findOne({ key: 'PRIMARY_LEDGER' });
        const available =
          sale.channel === 'local' ? currentState?.localStock || 0 : currentState?.onlineStock || 0;

        if (available < sale.quantitySold) {
          return res.status(400).json({
            message: `Insufficient ${sale.channel} stock to fulfill. Available: ${available}, Needed: ${sale.quantitySold}`,
          });
        }
      }

      sale.fulfillmentStatus = req.body.fulfillmentStatus;
    }

    if (req.body.amountReceived !== undefined) {
      const nextReceived = Number(req.body.amountReceived);
      if (Number.isNaN(nextReceived) || nextReceived < 0 || nextReceived > sale.totalSaleAmount) {
        return res.status(400).json({
          message: `Amount received must be between 0 and ${sale.totalSaleAmount}`,
        });
      }
      sale.amountReceived = nextReceived;
      sale.remainingAmount = Number((sale.totalSaleAmount - nextReceived).toFixed(2));
      sale.paymentStatus = resolvePaymentStatus(nextReceived, sale.totalSaleAmount);
    }

    await sale.save();
    const ledger = await recalculateBusinessState();
    res.json({ sale, ...ledger });
  } catch (error) {
    next(error);
  }
});

// DELETE /api/sales/:id
router.delete('/:id', async (req, res, next) => {
  try {
    const sale = await Sale.findById(req.params.id);
    if (!sale) {
      return res.status(404).json({ message: 'Sale record not found' });
    }

    await sale.deleteOne();
    const ledger = await recalculateBusinessState();
    res.json({ message: 'Sale deleted', ...ledger });
  } catch (error) {
    next(error);
  }
});

export default router;