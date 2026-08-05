const mongoose = require('mongoose');

const EXPENSE_CATEGORIES = [
  'Food & Dining', 'Groceries', 'Housing & Rent', 'Utilities', 'Transportation',
  'Healthcare', 'Entertainment', 'Shopping', 'Education', 'Insurance',
  'Debt & Loans', 'Travel', 'Subscriptions', 'Personal Care', 'Others',
];

const INCOME_CATEGORIES = [
  'Salary', 'Freelance', 'Business', 'Investments', 'Rental Income',
  'Gifts', 'Interest', 'Bonus', 'Refunds', 'Others',
];

const TransactionSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: ['income', 'expense'],
      required: true,
      index: true,
    },
    amount: {
      type: Number,
      required: [true, 'Amount is required'],
      min: [0.01, 'Amount must be greater than 0'],
    },
    category: {
      type: String,
      required: true,
      validate: {
        validator: function (value) {
          const list = this.type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
          return list.includes(value);
        },
        message: (props) => `${props.value} is not a valid category for this transaction type`,
      },
    },
    description: { type: String, trim: true, maxlength: 200, default: '' },
    paymentMethod: {
      type: String,
      enum: ['Cash', 'Card', 'Bank Transfer', 'UPI', 'Wallet', 'Other'],
      default: 'Other',
    },
    date: { type: Date, required: true, default: Date.now, index: true },
    tags: [{ type: String, trim: true }],
    isRecurring: { type: Boolean, default: false },
    recurringFrequency: {
      type: String,
      enum: ['none', 'daily', 'weekly', 'monthly', 'yearly'],
      default: 'none',
    },
  },
  { timestamps: true }
);

TransactionSchema.index({ user: 1, date: -1 });
TransactionSchema.index({ user: 1, type: 1, category: 1 });

TransactionSchema.statics.EXPENSE_CATEGORIES = EXPENSE_CATEGORIES;
TransactionSchema.statics.INCOME_CATEGORIES = INCOME_CATEGORIES;

module.exports = mongoose.model('Transaction', TransactionSchema);
