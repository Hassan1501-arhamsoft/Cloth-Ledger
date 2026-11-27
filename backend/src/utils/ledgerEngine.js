import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import BusinessState from '../models/BusinessState.js';
import Purchase from '../models/Purchase.js';
import Sale from '../models/Sale.js';
import Expense from '../models/Expense.js';
import CashTransaction from '../models/CashTransaction.js';
import StockMovement from '../models/StockMovement.js';
import PartnerPayout from '../models/PartnerPayout.js';

const EVENT_PRIORITY = {
  cash: 1,
  purchase: 2,
  stock: 3,
  sale: 4,
  expense: 5,
  payout: 6,
};

export const seedAdminAndState = async () => {
  const existingUser = await User.findOne();
  if (!existingUser) {
    const username = process.env.ADMIN_USERNAME || 'admin';
    const plainPassword = process.env.ADMIN_PASSWORD || 'admin123';
    const passwordHash = await bcrypt.hash(plainPassword, 10);
    await User.create({ username, passwordHash });
    console.log(`Admin account initialized for username: ${username}`);
  }

  const existingState = await BusinessState.findOne({ key: 'PRIMARY_LEDGER' });
  if (!existingState) {
    await BusinessState.create({ key: 'PRIMARY_LEDGER' });
    console.log('Primary BusinessState initialized');
  }
};

export const recalculateBusinessState = async () => {
  const [existingState, purchases, sales, expenses, cashTxns, stockMoves, payouts] =
    await Promise.all([
      BusinessState.findOne({ key: 'PRIMARY_LEDGER' }).lean(),
      Purchase.find().lean(),
      Sale.find().lean(),
      Expense.find().lean(),
      CashTransaction.find().lean(),
      StockMovement.find().lean(),
      PartnerPayout.find().lean(),
    ]);

  const localProfitPercent = existingState?.localProfitPercent || 0;
  const onlineProfitPercent = existingState?.onlineProfitPercent || 0;
  const profitShareMode = existingState?.profitShareMode || 'channel_net';

  const events = [
    ...cashTxns.map((item) => ({
      kind: 'cash',
      date: new Date(item.date).getTime(),
      createdAt: new Date(item.createdAt).getTime(),
      doc: item,
    })),
    ...purchases.map((item) => ({
      kind: 'purchase',
      date: new Date(item.purchaseDate).getTime(),
      createdAt: new Date(item.createdAt).getTime(),
      doc: item,
    })),
    ...sales.map((item) => ({
      kind: 'sale',
      date: new Date(item.saleDate).getTime(),
      createdAt: new Date(item.createdAt).getTime(),
      doc: item,
    })),
    ...expenses.map((item) => ({
      kind: 'expense',
      date: new Date(item.date).getTime(),
      createdAt: new Date(item.createdAt).getTime(),
      doc: item,
    })),
    ...stockMoves.map((item) => ({
      kind: 'stock',
      date: new Date(item.date).getTime(),
      createdAt: new Date(item.createdAt).getTime(),
      doc: item,
    })),
    ...payouts.map((item) => ({
      kind: 'payout',
      date: new Date(item.date).getTime(),
      createdAt: new Date(item.createdAt).getTime(),
      doc: item,
    })),
  ];

  events.sort(
    (a, b) =>
      a.date - b.date ||
      EVENT_PRIORITY[a.kind] - EVENT_PRIORITY[b.kind] ||
      a.createdAt - b.createdAt
  );

  let initialCash = 0;
  let currentCash = 0;
  let localStock = 0;
  let onlineStock = 0;
  let weightedAvgCost = 0;
  let totalPurchasedQty = 0;
  let totalSoldQty = 0;

  let totalPurchasesCost = 0;
  let totalPurchasePaid = 0;
  let totalSalesRevenue = 0;
  let totalSalesReceived = 0;
  let totalPendingReceivables = 0;
  let totalDeliveryCharges = 0;
  let totalExpenses = 0;
  let totalPaidExpenses = 0;
  let totalFulfilledSaleProfit = 0;
  let totalStockLoss = 0;

  // Channel-level profit tracking
  let localSaleProfit = 0;
  let onlineSaleProfit = 0;
  let localExpenses = 0;
  let onlineExpenses = 0;
  let generalExpenses = 0;
  let localStockLoss = 0;
  let onlineStockLoss = 0;

  // Partner payout tracking
  let localPartnerPaid = 0;
  let onlinePartnerPaid = 0;

  const saleBulkOps = [];
  const stockBulkOps = [];

  for (const event of events) {
    const d = event.doc;

    if (event.kind === 'cash') {
      if (d.type === 'initial_investment') {
        initialCash += d.amount;
        currentCash += d.amount;
      } else if (d.type === 'other_cash_in') {
        currentCash += d.amount;
      } else if (d.type === 'other_cash_out') {
        currentCash -= d.amount;
      }
    } else if (event.kind === 'purchase') {
      const currentTotalStock = localStock + onlineStock;
      const newTotalStock = currentTotalStock + d.quantity;

      if (newTotalStock > 0) {
        weightedAvgCost =
          (currentTotalStock * weightedAvgCost + d.totalPurchaseCost) / newTotalStock;
      }

      localStock += d.localQty;
      onlineStock += d.onlineQty;
      totalPurchasedQty += d.quantity;
      totalPurchasesCost += d.totalPurchaseCost;
      totalPurchasePaid += d.paymentMade;
      currentCash -= d.paymentMade;
    } else if (event.kind === 'sale') {
      currentCash += d.amountReceived;
      currentCash -= d.deliveryCharge || 0;

      totalSalesReceived += d.amountReceived;
      totalPendingReceivables += d.remainingAmount;
      totalDeliveryCharges += d.deliveryCharge || 0;

      const costAtSale = Number(weightedAvgCost.toFixed(2));
      let saleProfit = 0;

      if (d.fulfillmentStatus === 'fulfilled') {
        saleProfit = Number(
          (d.totalSaleAmount - d.quantitySold * costAtSale - (d.deliveryCharge || 0)).toFixed(2)
        );
        if (d.channel === 'local') {
          localStock -= d.quantitySold;
          localSaleProfit += saleProfit;
        } else {
          onlineStock -= d.quantitySold;
          onlineSaleProfit += saleProfit;
        }
        totalSoldQty += d.quantitySold;
        totalSalesRevenue += d.totalSaleAmount;
        totalFulfilledSaleProfit += saleProfit;
      }

      if (d.costPerSuitAtSale !== costAtSale || d.saleProfit !== saleProfit) {
        saleBulkOps.push({
          updateOne: {
            filter: { _id: d._id },
            update: { $set: { costPerSuitAtSale: costAtSale, saleProfit } },
          },
        });
      }
    } else if (event.kind === 'expense') {
      totalExpenses += d.amount;
      if (d.channel === 'local') {
        localExpenses += d.amount;
      } else if (d.channel === 'online') {
        onlineExpenses += d.amount;
      } else {
        generalExpenses += d.amount;
      }

      if (d.paymentStatus === 'paid') {
        totalPaidExpenses += d.amount;
        currentCash -= d.amount;
      }
    } else if (event.kind === 'stock') {
      if (d.type === 'transfer') {
        if (d.fromChannel === 'local') {
          localStock -= d.quantity;
          onlineStock += d.quantity;
        } else {
          onlineStock -= d.quantity;
          localStock += d.quantity;
        }
      } else if (d.type === 'adjustment') {
        const lossAmount =
          d.quantity < 0 ? Number((Math.abs(d.quantity) * weightedAvgCost).toFixed(2)) : 0;
        totalStockLoss += lossAmount;

        if (d.channel === 'local') {
          localStock += d.quantity;
          localStockLoss += lossAmount;
        } else {
          onlineStock += d.quantity;
          onlineStockLoss += lossAmount;
        }

        if (d.lossAmount !== lossAmount) {
          stockBulkOps.push({
            updateOne: {
              filter: { _id: d._id },
              update: { $set: { lossAmount } },
            },
          });
        }
      }
    } else if (event.kind === 'payout') {
      currentCash -= d.amount;
      if (d.channel === 'local') {
        localPartnerPaid += d.amount;
      } else {
        onlinePartnerPaid += d.amount;
      }
    }
  }

  if (saleBulkOps.length > 0) await Sale.bulkWrite(saleBulkOps);
  if (stockBulkOps.length > 0) await StockMovement.bulkWrite(stockBulkOps);

  const roundedWAC = Number(weightedAvgCost.toFixed(2));
  const roundedCash = Number(currentCash.toFixed(2));
  const totalAvailableStock = localStock + onlineStock;
  const inventoryValue = Number((totalAvailableStock * roundedWAC).toFixed(2));
  const netProfit = Number(
    (totalFulfilledSaleProfit - totalExpenses - totalStockLoss).toFixed(2)
  );

  const localNetProfit = Number((localSaleProfit - localExpenses - localStockLoss).toFixed(2));
  const onlineNetProfit = Number((onlineSaleProfit - onlineExpenses - onlineStockLoss).toFixed(2));

  const localProfitBase = profitShareMode === 'total_net' ? netProfit : localNetProfit;
  const onlineProfitBase = profitShareMode === 'total_net' ? netProfit : onlineNetProfit;

  const localPartnerEarned =
    localProfitBase > 0 ? Number(((localProfitBase * localProfitPercent) / 100).toFixed(2)) : 0;
  const onlinePartnerEarned =
    onlineProfitBase > 0 ? Number(((onlineProfitBase * onlineProfitPercent) / 100).toFixed(2)) : 0;

  const localPartnerBalance = Number((localPartnerEarned - localPartnerPaid).toFixed(2));
  const onlinePartnerBalance = Number((onlinePartnerEarned - onlinePartnerPaid).toFixed(2));
  const ownerNetProfit = Number(
    (netProfit - localPartnerEarned - onlinePartnerEarned).toFixed(2)
  );

  const state = await BusinessState.findOneAndUpdate(
    { key: 'PRIMARY_LEDGER' },
    {
      initialCash: Number(initialCash.toFixed(2)),
      currentCash: roundedCash,
      localStock,
      onlineStock,
      weightedAvgCost: roundedWAC,
      totalPurchasedQty,
      totalSoldQty,
    },
    { new: true, upsert: true }
  );

  return {
    state,
    metrics: {
      totalAvailableStock,
      inventoryValue,
      totalPurchasesCost: Number(totalPurchasesCost.toFixed(2)),
      totalPurchasePaid: Number(totalPurchasePaid.toFixed(2)),
      totalSalesRevenue: Number(totalSalesRevenue.toFixed(2)),
      totalSalesReceived: Number(totalSalesReceived.toFixed(2)),
      totalPendingReceivables: Number(totalPendingReceivables.toFixed(2)),
      totalDeliveryCharges: Number(totalDeliveryCharges.toFixed(2)),
      totalExpenses: Number(totalExpenses.toFixed(2)),
      totalPaidExpenses: Number(totalPaidExpenses.toFixed(2)),
      totalStockLoss: Number(totalStockLoss.toFixed(2)),
      netProfit,
      profitSharing: {
        profitShareMode,
        localProfitPercent,
        onlineProfitPercent,
        localSaleProfit: Number(localSaleProfit.toFixed(2)),
        onlineSaleProfit: Number(onlineSaleProfit.toFixed(2)),
        localExpenses: Number(localExpenses.toFixed(2)),
        onlineExpenses: Number(onlineExpenses.toFixed(2)),
        generalExpenses: Number(generalExpenses.toFixed(2)),
        localStockLoss: Number(localStockLoss.toFixed(2)),
        onlineStockLoss: Number(onlineStockLoss.toFixed(2)),
        localNetProfit,
        onlineNetProfit,
        localPartnerEarned,
        onlinePartnerEarned,
        localPartnerPaid: Number(localPartnerPaid.toFixed(2)),
        onlinePartnerPaid: Number(onlinePartnerPaid.toFixed(2)),
        localPartnerBalance,
        onlinePartnerBalance,
        ownerNetProfit,
      },
    },
  };
};