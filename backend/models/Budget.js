const mongoose = require('mongoose');

/**
 * Stores budget limits per user, per period, optionally scoped to a category.
 * A document with category = 'Overall' represents the total spending limit for that period.
 */
const BudgetSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    period: {
      type: String,
      enum: ['daily', 'weekly', 'monthly', 'yearly'],
      required: true,
    },
    category: {
      type: String,
      default: 'Overall',
    },
    limit: {
      type: Number,
      required: [true, 'Budget limit is required'],
      min: [0, 'Limit cannot be negative'],
    },
    alertThresholdPercent: {
      type: Number,
      default: 80, // notify user visually when 80% of budget is used
    },
  },
  { timestamps: true }
);

BudgetSchema.index({ user: 1, period: 1, category: 1 }, { unique: true });

module.exports = mongoose.model('Budget', BudgetSchema);
