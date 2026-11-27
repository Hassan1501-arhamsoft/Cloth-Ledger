import assert from 'node:assert/strict';
import dotenv from 'dotenv';

dotenv.config();

const BASE_URL = `http://localhost:${process.env.PORT || 5000}/api`;
const USERNAME = process.env.ADMIN_USERNAME || 'admin';
const PASSWORD = process.env.ADMIN_PASSWORD || 'admin123';

const request = async (path, { method = 'GET', token, body } = {}) => {
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(`${method} ${path} failed (${res.status}): ${data.message || JSON.stringify(data)}`);
  }
  return data;
};

const runVerification = async () => {
  console.log('1. Authenticating admin...');
  const { token } = await request('/auth/login', {
    method: 'POST',
    body: { username: USERNAME, password: PASSWORD },
  });
  assert.ok(token, 'JWT token must be returned');

  // Safety check: do not pollute or wipe real user records
  const initialDash = await request('/dashboard', { token });
  if (
    initialDash.state.initialCash !== 0 ||
    initialDash.state.totalPurchasedQty !== 0 ||
    initialDash.recentTransactions.length > 0
  ) {
    console.log('Database already contains live records. Skipping destructive test to protect your data.');
    process.exit(0);
  }

  const createdIds = {
    cash: [],
    purchases: [],
    sales: [],
    expenses: [],
    movements: [],
  };

  try {
    console.log('2. Recording Initial Investment (PKR 100,000)...');
    const cashRes = await request('/cash', {
      method: 'POST',
      token,
      body: {
        date: '2026-11-27',
        type: 'initial_investment',
        amount: 100000,
        notes: 'Verification seed capital',
      },
    });
    createdIds.cash.push(cashRes.entry._id);
    assert.equal(cashRes.state.currentCash, 100000);

    console.log('3. Recording Purchase #1 (20 suits @ 2000 + 1000 travel = 41,000; WAC = 2,050)...');
    const pur1 = await request('/purchases', {
      method: 'POST',
      token,
      body: {
        purchaseDate: '2026-11-27',
        supplierName: 'Test Supplier A',
        quantity: 20,
        costPerSuit: 2000,
        travelExpense: 1000,
        otherExpense: 0,
        paymentMade: 30000,
        localQty: 12,
        onlineQty: 8,
      },
    });
    createdIds.purchases.push(pur1.purchase._id);
    assert.equal(pur1.state.weightedAvgCost, 2050);
    assert.equal(pur1.state.localStock, 12);
    assert.equal(pur1.state.onlineStock, 8);
    assert.equal(pur1.state.currentCash, 70000);

    console.log('4. Recording Purchase #2 (10 suits @ 2300 + 500 travel = 23,500; WAC = 2,150)...');
    const pur2 = await request('/purchases', {
      method: 'POST',
      token,
      body: {
        purchaseDate: '2026-11-27',
        supplierName: 'Test Supplier B',
        quantity: 10,
        costPerSuit: 2300,
        travelExpense: 500,
        otherExpense: 0,
        paymentMade: 23500,
        localQty: 5,
        onlineQty: 5,
      },
    });
    createdIds.purchases.push(pur2.purchase._id);
    assert.equal(pur2.state.weightedAvgCost, 2150);
    assert.equal(pur2.state.localStock, 17);
    assert.equal(pur2.state.onlineStock, 13);
    assert.equal(pur2.state.currentCash, 46500);

    console.log('5. Transferring 2 suits from Local to Online (15 Local / 15 Online)...');
    const transfer = await request('/inventory/transfer', {
      method: 'POST',
      token,
      body: {
        date: '2026-11-27',
        fromChannel: 'local',
        toChannel: 'online',
        quantity: 2,
        reason: 'Rebalance stock',
      },
    });
    createdIds.movements.push(transfer.movement._id);
    assert.equal(transfer.state.localStock, 15);
    assert.equal(transfer.state.onlineStock, 15);
    assert.equal(transfer.state.weightedAvgCost, 2150);

    console.log('6. Recording Fulfilled Online Sale (10 suits @ 3200, received 20,000, delivery 400)...');
    const sale1 = await request('/sales', {
      method: 'POST',
      token,
      body: {
        saleDate: '2026-11-27',
        channel: 'online',
        quantitySold: 10,
        sellingPricePerSuit: 3200,
        amountReceived: 20000,
        deliveryCharge: 400,
        fulfillmentStatus: 'fulfilled',
      },
    });
    createdIds.sales.push(sale1.sale._id);
    // Profit = 32000 - (10 * 2150) - 400 = 10100
    assert.equal(sale1.sale.saleProfit, 10100);
    assert.equal(sale1.sale.remainingAmount, 12000);
    assert.equal(sale1.sale.paymentStatus, 'partial');
    assert.equal(sale1.state.onlineStock, 5);
    assert.equal(sale1.state.currentCash, 66100);

    console.log('7. Recording Pending Local Sale (3 suits — must NOT deduct stock or add profit)...');
    const sale2 = await request('/sales', {
      method: 'POST',
      token,
      body: {
        saleDate: '2026-11-27',
        channel: 'local',
        quantitySold: 3,
        sellingPricePerSuit: 3000,
        amountReceived: 0,
        deliveryCharge: 0,
        fulfillmentStatus: 'pending',
      },
    });
    createdIds.sales.push(sale2.sale._id);
    assert.equal(sale2.state.localStock, 15);
    assert.equal(sale2.metrics.totalSalesRevenue, 32000);

    console.log('8. Recording Expenses (PKR 1,500 paid + PKR 500 unpaid) & 1 Damaged Suit Loss...');
    const exp1 = await request('/expenses', {
      method: 'POST',
      token,
      body: {
        date: '2026-11-27',
        title: 'Packaging',
        amount: 1500,
        channel: 'general',
        paymentStatus: 'paid',
      },
    });
    createdIds.expenses.push(exp1.expense._id);

    const exp2 = await request('/expenses', {
      method: 'POST',
      token,
      body: {
        date: '2026-11-27',
        title: 'Pending Ad Bill',
        amount: 500,
        channel: 'online',
        paymentStatus: 'unpaid',
      },
    });
    createdIds.expenses.push(exp2.expense._id);

    const adj = await request('/inventory/adjust', {
      method: 'POST',
      token,
      body: {
        date: '2026-11-27',
        channel: 'local',
        quantity: -1,
        reason: 'Damaged suit',
      },
    });
    createdIds.movements.push(adj.movement._id);

    console.log('9. Auditing Final Dashboard & Reports Reconciliation...');
    const finalDash = await request('/dashboard', { token });
    const finalReport = await request('/reports', { token });

    assert.equal(finalDash.state.currentCash, 64600, 'Cash must equal PKR 64,600');
    assert.equal(finalDash.state.localStock, 14, 'Local stock must equal 14');
    assert.equal(finalDash.state.onlineStock, 5, 'Online stock must equal 5');
    assert.equal(finalDash.metrics.totalAvailableStock, 19, 'Total stock must equal 19');
    assert.equal(finalDash.metrics.inventoryValue, 40850, 'Inventory value must equal PKR 40,850');
    assert.equal(finalDash.metrics.totalStockLoss, 2150, 'Stock loss must equal PKR 2,150');
    // Net Profit = 10100 (sale profit) - 2000 (expenses) - 2150 (stock loss) = 5950
    assert.equal(finalDash.metrics.netProfit, 5950, 'Net profit must equal PKR 5,950');
    assert.equal(finalReport.periodSummary.estimatedProfit, 8100, 'Period operating profit before stock loss = 8,100');

    console.log('ALL FINANCIAL & INVENTORY ASSERTIONS PASSED!');
  } finally {
    console.log('Cleaning up verification records...');
    for (const id of createdIds.sales) await request(`/sales/${id}`, { method: 'DELETE', token });
    for (const id of createdIds.movements)
      await request(`/inventory/movements/${id}`, { method: 'DELETE', token });
    for (const id of createdIds.expenses) await request(`/expenses/${id}`, { method: 'DELETE', token });
    for (const id of createdIds.purchases)
      await request(`/purchases/${id}`, { method: 'DELETE', token });
    for (const id of createdIds.cash) await request(`/cash/${id}`, { method: 'DELETE', token });

    const cleanDash = await request('/dashboard', { token });
    assert.equal(cleanDash.state.currentCash, 0);
    assert.equal(cleanDash.metrics.totalAvailableStock, 0);
    console.log('Database restored cleanly to 0.');
  }
};

runVerification().catch((err) => {
  console.error('VERIFICATION FAILED:', err.message);
  process.exit(1);
});