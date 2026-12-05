const mongoose = require('mongoose');

const transactionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    type: {
      type: String,
      enum: ['spend', 'earn'],
      required: true
    },
    amount: {
      type: Number,
      required: true,
      min: 1
    },
    source: {
      type: String,
      enum: ['unlock', 'daily_login'],
      required: true
    },
    chapterId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null
    }
  },
  {
    timestamps: { createdAt: true, updatedAt: false }
  }
);

module.exports = mongoose.model('Transaction', transactionSchema);
