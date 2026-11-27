import express from 'express';
import Purchase from '../models/Purchase.js';
import Sale from '../models/Sale.js';
import Expense from '../models/Expense.js';
import { recalculateBusinessState } from '../utils/ledgerEngine.js';

const router = express.Router();

const getWeekKey = (dateObj) => {
  const d = new Date(Date.UTC(dateObj.getUTCFullYear(), dateObj.getUTCMonth(), dateObj.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 1 - dayNum);
  return d.toISOString().slice(0, 10);
};

// GET /api/reports
router.get('/', async (req, res, next) => {
  try {
    const { startDate, endDate } = req.query;
    const { state, metrics } = await recalculateBusinessState();

    const dateFilter = {};
    if (startDate) dateFilter.$gte = new Date(startDate);
    if (endDate) {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      dateFilter.$lte = end;
    }

    const saleQuery = { fulfillmentStatus: 'fulfilled' };
    const purchaseQuery = {};
    const expenseQuery = {};

    if (startDate || endDate) {
      saleQuery.saleDate = dateFilter;
      purchaseQuery.purchaseDate = dateFilter;
      expenseQuery.date = dateFilter;
    }

    const [sales, purchases, expenses] = await Promise.all([
      Sale.find(saleQuery).sort({ saleDate: 1 }).lean(),
      Purchase.find(purchaseQuery).sort({ purchaseDate: -1 }).lean(),
      Expense.find(expenseQuery).sort({ date: -1 }).lean(),
    ]);

    const dailyMap = {};
    const weeklyMap = {};
    const monthlyMap = {};
    const channelStats = {
      local: { channel: 'Local', orders: 0, unitsSold: 0, revenue: 0, profit: 0 },
      online: { channel: 'Online', orders: 0, unitsSold: 0, revenue: 0, profit: 0 },
    };

    for (const s of sales) {
      const dt = new Date(s.saleDate);
      const dayKey = dt.toISOString().slice(0, 10);
      const weekKey = getWeekKey(dt);
      const monthKey = dayKey.slice(0, 7);

      for (const [map, key] of [
        [dailyMap, dayKey],
        [weeklyMap, weekKey],
        [monthlyMap, monthKey],
      ]) {
        if (!map[key]) {
          map[key] = { period: key, orders: 0, units: 0, revenue: 0, profit: 0 };
        }
        map[key].orders += 1;
        map[key].units += s.quantitySold;
        map[key].revenue += s.totalSaleAmount;
        map[key].profit += s.saleProfit;
      }

      const target = channelStats[s.channel];
      if (target) {
        target.orders += 1;
        target.unitsSold += s.quantitySold;
        target.revenue += s.totalSaleAmount;
        target.profit += s.saleProfit;
      }
    }

    const periodPurchasesTotal = purchases.reduce((sum, p) => sum + p.totalPurchaseCost, 0);
    const periodExpensesTotal = expenses.reduce((sum, e) => sum + e.amount, 0);
    const periodSalesTotal = sales.reduce((sum, s) => sum + s.totalSaleAmount, 0);
    const periodGrossProfit = sales.reduce((sum, s) => sum + s.saleProfit, 0);

    res.json({
      state,
      metrics,
      periodSummary: {
        salesRevenue: Number(periodSalesTotal.toFixed(2)),
        purchasesCost: Number(periodPurchasesTotal.toFixed(2)),
        expensesCost: Number(periodExpensesTotal.toFixed(2)),
        estimatedProfit: Number((periodGrossProfit - periodExpensesTotal).toFixed(2)),
      },
      dailySales: Object.values(dailyMap),
      weeklySales: Object.values(weeklyMap),
      monthlySales: Object.values(monthlyMap),
      channelComparison: [channelStats.local, channelStats.online],
      records: { sales, purchases, expenses },
    });
  } catch (error) {
    next(error);
  }
});

export default router;