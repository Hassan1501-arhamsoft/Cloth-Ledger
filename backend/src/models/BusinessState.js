import mongoose from 'mongoose';

const businessStateSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      default: 'PRIMARY_LEDGER',
      unique: true,
    },
    initialCash: {
      type: Number,
      default: 0,
    },
    currentCash: {
      type: Number,
      default: 0,
    },
    localStock: {
      type: Number,
      default: 0,
    },
    onlineStock: {
      type: Number,
      default: 0,
    },
    weightedAvgCost: {
      type: Number,
      default: 0,
    },
    totalPurchasedQty: {
      type: Number,
      default: 0,
    },
    totalSoldQty: {
      type: Number,
      default: 0,
    },
    localProfitPercent: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },
    onlineProfitPercent: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },
    profitShareMode: {
      type: String,
      enum: ['channel_net', 'total_net'],
      default: 'channel_net',
    },
  },
  { timestamps: true }
);

export default mongoose.model('BusinessState', businessStateSchema);