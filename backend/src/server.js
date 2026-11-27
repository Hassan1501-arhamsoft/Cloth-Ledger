import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import connectDB from './config/db.js';
import { seedAdminAndState } from './utils/ledgerEngine.js';
import { protect } from './middleware/authMiddleware.js';

import authRoutes from './routes/authRoutes.js';
import dashboardRoutes from './routes/dashboardRoutes.js';
import purchaseRoutes from './routes/purchaseRoutes.js';
import saleRoutes from './routes/saleRoutes.js';
import inventoryRoutes from './routes/inventoryRoutes.js';
import expenseRoutes from './routes/expenseRoutes.js';
import cashRoutes from './routes/cashRoutes.js';
import reportRoutes from './routes/reportRoutes.js';
import profitShareRoutes from './routes/profitShareRoutes.js';

dotenv.config();

const app = express();

const allowedOrigin = (process.env.CLIENT_URL || 'http://localhost:5173').replace(/\/+$/, '');

app.use(
  cors({
    origin: allowedOrigin,
    credentials: true,
  })
);
app.use(express.json());

// Public Routes
app.get('/api/health', (req, res) => {
  const dbReady = mongoose.connection.readyState === 1;
  res.status(dbReady ? 200 : 503).json({
    status: dbReady ? 'ok' : 'error',
    database: dbReady ? 'connected' : 'disconnected',
    currency: 'PKR',
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/auth', authRoutes);

// Protected Business Ledger Routes
app.use('/api/dashboard', protect, dashboardRoutes);
app.use('/api/purchases', protect, purchaseRoutes);
app.use('/api/sales', protect, saleRoutes);
app.use('/api/inventory', protect, inventoryRoutes);
app.use('/api/expenses', protect, expenseRoutes);
app.use('/api/cash', protect, cashRoutes);
app.use('/api/reports', protect, reportRoutes);
app.use('/api/profit-share', protect, profitShareRoutes);

// Centralized Error Handler
app.use((err, req, res, next) => {
  console.error(err.stack);
  const statusCode = err.statusCode || 500;
  res.status(statusCode).json({
    message: err.message || 'Internal Server Error',
  });
});

const PORT = process.env.PORT || 5000;

connectDB().then(async () => {
  await seedAdminAndState();
  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
});