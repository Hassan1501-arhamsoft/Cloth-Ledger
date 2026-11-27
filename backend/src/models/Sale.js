import mongoose from 'mongoose';

const saleItemSchema = new mongoose.Schema(
  {
    suitName: {
      type: String,
      required: true,
      trim: true,
    },
    category: {
      type: String,
      trim: true,
      default: 'General',
    },
    quantity: {
      type: Number,
      required: true,
      min: 1,
    },
    sellingPricePerSuit: {
      type: Number,
      required: true,
      min: 0,
    },
    subtotal: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  { _id: false }
);

const saleSchema = new mongoose.Schema(
  {
    saleDate: {
      type: Date,
      required: true,
    },
    channel: {
      type: String,
      enum: ['local', 'online'],
      required: true,
    },
    items: {
      type: [saleItemSchema],
      default: [],
    },
    quantitySold: {
      type: Number,
      required: true,
      min: 1,
    },
    sellingPricePerSuit: {
      type: Number,
      required: true,
      min: 0,
    },
    totalSaleAmount: {
      type: Number,
      required: true,
      min: 0,
    },
    amountReceived: {
      type: Number,
      required: true,
      min: 0,
    },
    remainingAmount: {
      type: Number,
      required: true,
      min: 0,
    },
    deliveryCharge: {
      type: Number,
      default: 0,
      min: 0,
    },
    costPerSuitAtSale: {
      type: Number,
      default: 0,
    },
    saleProfit: {
      type: Number,
      default: 0,
    },
    fulfillmentStatus: {
      type: String,
      enum: ['fulfilled', 'pending'],
      default: 'fulfilled',
    },
    paymentStatus: {
      type: String,
      enum: ['paid', 'partial', 'unpaid'],
      default: 'paid',
    },
    notes: {
      type: String,
      trim: true,
      default: '',
    },
  },
  { timestamps: true }
);

export default mongoose.model('Sale', saleSchema);