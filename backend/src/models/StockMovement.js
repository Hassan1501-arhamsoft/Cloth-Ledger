import mongoose from 'mongoose';

const stockMovementSchema = new mongoose.Schema(
  {
    date: {
      type: Date,
      required: true,
    },
    type: {
      type: String,
      enum: ['transfer', 'adjustment'],
      required: true,
    },
    fromChannel: {
      type: String,
      enum: ['local', 'online'],
    },
    toChannel: {
      type: String,
      enum: ['local', 'online'],
    },
    channel: {
      type: String,
      enum: ['local', 'online'],
    },
    quantity: {
      type: Number,
      required: true,
    },
    lossAmount: {
      type: Number,
      default: 0,
    },
    reason: {
      type: String,
      trim: true,
      default: '',
    },
  },
  { timestamps: true }
);

export default mongoose.model('StockMovement', stockMovementSchema);