import mongoose from 'mongoose';

const partnerPayoutSchema = new mongoose.Schema(
  {
    date: {
      type: Date,
      required: true,
    },
    channel: {
      type: String,
      enum: ['local', 'online'],
      required: true,
    },
    amount: {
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

export default mongoose.model('PartnerPayout', partnerPayoutSchema);