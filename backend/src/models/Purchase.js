import mongoose from 'mongoose';

const purchaseItemSchema = new mongoose.Schema(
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
    costPerSuit: {
      type: Number,
      required: true,
      min: 0,
    },
    effectiveCostPerSuit: {
      type: Number,
      required: true,
      min: 0,
    },
    subtotal: {
      type: Number,
      required: true,
      min: 0,
    },
    localQty: {
      type: Number,
      required: true,
      min: 0,
    },
    onlineQty: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  { _id: false }
);

const purchaseSchema = new mongoose.Schema(
  {
    purchaseDate: {
      type: Date,
      required: true,
    },
    supplierName: {
      type: String,
      trim: true,
      default: '',
    },
    items: {
      type: [purchaseItemSchema],
      default: [],
    },
    quantity: {
      type: Number,
      required: true,
      min: 1,
    },
    costPerSuit: {
      type: Number,
      required: true,
      min: 0,
    },
    travelExpense: {
      type: Number,
      default: 0,
      min: 0,
    },
    otherExpense: {
      type: Number,
      default: 0,
      min: 0,
    },
    totalPurchaseCost: {
      type: Number,
      required: true,
      min: 0,
    },
    effectiveCostPerSuit: {
      type: Number,
      required: true,
      min: 0,
    },
    paymentMade: {
      type: Number,
      required: true,
      min: 0,
    },
    localQty: {
      type: Number,
      required: true,
      min: 0,
    },
    onlineQty: {
      type: Number,
      required: true,
      min: 0,
    },
    notes: {
      type: String,
      trim: true,
      default: '',
    },
  },
  { timestamps: true }
);

export default mongoose.model('Purchase', purchaseSchema);