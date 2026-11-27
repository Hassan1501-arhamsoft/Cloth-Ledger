import express from 'express';
import Purchase from '../models/Purchase.js';
import BusinessState from '../models/BusinessState.js';
import { recalculateBusinessState } from '../utils/ledgerEngine.js';

const router = express.Router();

// GET /api/purchases
router.get('/', async (req, res, next) => {
  try {
    const { search, startDate, endDate } = req.query;
    const filter = {};

    if (search) {
      filter.$or = [
        { supplierName: { $regex: search, $options: 'i' } },
        { notes: { $regex: search, $options: 'i' } },
        { 'items.suitName': { $regex: search, $options: 'i' } },
        { 'items.category': { $regex: search, $options: 'i' } },
      ];
    }

    if (startDate || endDate) {
      filter.purchaseDate = {};
      if (startDate) filter.purchaseDate.$gte = new Date(startDate);
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        filter.purchaseDate.$lte = end;
      }
    }

    const purchases = await Purchase.find(filter).sort({ purchaseDate: -1, createdAt: -1 });
    res.json(purchases);
  } catch (error) {
    next(error);
  }
});

// POST /api/purchases
router.post('/', async (req, res, next) => {
  try {
    const {
      purchaseDate,
      supplierName = '',
      travelExpense = 0,
      otherExpense = 0,
      paymentMade,
      notes = '',
      items,
    } = req.body;

    if (!purchaseDate) {
      return res.status(400).json({ message: 'Purchase date is required' });
    }

    const travel = Number(travelExpense) || 0;
    const other = Number(otherExpense) || 0;
    const paid = Number(paymentMade) || 0;

    if (travel < 0 || other < 0 || paid < 0) {
      return res.status(400).json({ message: 'Expenses and payment amount cannot be negative' });
    }

    let normalizedItems = [];

    if (Array.isArray(items) && items.length > 0) {
      for (let i = 0; i < items.length; i += 1) {
        const row = items[i];
        const suitName = String(row.suitName || '').trim();
        const category = String(row.category || 'General').trim() || 'General';
        const qty = Number(row.quantity);
        const unitCost = Number(row.costPerSuit);
        const local = Number(row.localQty) || 0;
        const online = Number(row.onlineQty) || 0;

        if (!suitName) {
          return res.status(400).json({ message: `Row ${i + 1}: Suit name is required` });
        }
        if (!qty || qty <= 0 || Number.isNaN(unitCost) || unitCost < 0) {
          return res.status(400).json({
            message: `Row ${i + 1} (${suitName}): Valid quantity and cost per suit are required`,
          });
        }
        if (local < 0 || online < 0 || local + online !== qty) {
          return res.status(400).json({
            message: `Row ${i + 1} (${suitName}): Local (${local}) + Online (${online}) must equal quantity (${qty})`,
          });
        }

        normalizedItems.push({
          suitName,
          category,
          quantity: qty,
          costPerSuit: unitCost,
          subtotal: Number((qty * unitCost).toFixed(2)),
          localQty: local,
          onlineQty: online,
          effectiveCostPerSuit: unitCost,
        });
      }
    } else {
      // Fallback for single-item payloads
      const qty = Number(req.body.quantity);
      const unitCost = Number(req.body.costPerSuit);
      const local = Number(req.body.localQty) || 0;
      const online = Number(req.body.onlineQty) || 0;

      if (!qty || qty <= 0 || Number.isNaN(unitCost) || unitCost < 0) {
        return res.status(400).json({ message: 'Valid quantity and cost per suit are required' });
      }
      if (local + online !== qty) {
        return res.status(400).json({
          message: `Local (${local}) + Online (${online}) must equal total quantity (${qty})`,
        });
      }

      normalizedItems = [
        {
          suitName: notes.trim() || 'Standard Suit',
          category: 'General',
          quantity: qty,
          costPerSuit: unitCost,
          subtotal: Number((qty * unitCost).toFixed(2)),
          localQty: local,
          onlineQty: online,
          effectiveCostPerSuit: unitCost,
        },
      ];
    }

    const totalQty = normalizedItems.reduce((sum, item) => sum + item.quantity, 0);
    const itemsBaseSubtotal = normalizedItems.reduce((sum, item) => sum + item.subtotal, 0);
    const totalLocalQty = normalizedItems.reduce((sum, item) => sum + item.localQty, 0);
    const totalOnlineQty = normalizedItems.reduce((sum, item) => sum + item.onlineQty, 0);

    const extraTotal = travel + other;
    const extraPerSuit = totalQty > 0 ? extraTotal / totalQty : 0;

    normalizedItems = normalizedItems.map((item) => ({
      ...item,
      effectiveCostPerSuit: Number((item.costPerSuit + extraPerSuit).toFixed(2)),
    }));

    const totalPurchaseCost = Number((itemsBaseSubtotal + extraTotal).toFixed(2));
    const avgBaseCostPerSuit = Number((itemsBaseSubtotal / totalQty).toFixed(2));
    const effectiveCostPerSuit = Number((totalPurchaseCost / totalQty).toFixed(2));

    const purchase = await Purchase.create({
      purchaseDate,
      supplierName,
      items: normalizedItems,
      quantity: totalQty,
      costPerSuit: avgBaseCostPerSuit,
      travelExpense: travel,
      otherExpense: other,
      totalPurchaseCost,
      effectiveCostPerSuit,
      paymentMade: paid,
      localQty: totalLocalQty,
      onlineQty: totalOnlineQty,
      notes,
    });

    const ledger = await recalculateBusinessState();
    res.status(201).json({ purchase, ...ledger });
  } catch (error) {
    next(error);
  }
});

// DELETE /api/purchases/:id
router.delete('/:id', async (req, res, next) => {
  try {
    const purchase = await Purchase.findById(req.params.id);
    if (!purchase) {
      return res.status(404).json({ message: 'Purchase record not found' });
    }

    const currentState = await BusinessState.findOne({ key: 'PRIMARY_LEDGER' });
    if (
      currentState &&
      (currentState.localStock < purchase.localQty || currentState.onlineStock < purchase.onlineQty)
    ) {
      return res.status(400).json({
        message: 'Cannot delete purchase because allocated suits have already been sold or transferred',
      });
    }

    await purchase.deleteOne();
    const ledger = await recalculateBusinessState();
    res.json({ message: 'Purchase deleted', ...ledger });
  } catch (error) {
    next(error);
  }
});

export default router;