const Budget = require('../models/Budget');
const Transaction = require('../models/Transaction');
const { catchAsync, AppError } = require('../middleware/errorHandler');
const { getRangeForPeriod, round2 } = require('../utils/financeCalculations');

// @route   GET /api/budgets
exports.getBudgets = catchAsync(async (req, res) => {
  const budgets = await Budget.find({ user: req.user.id }).sort('period category');

  // Attach current utilization for each budget
  const enriched = await Promise.all(
    budgets.map(async (b) => {
      const { start, end } = getRangeForPeriod(b.period);
      const filter = {
        user: req.user._id, // aggregate() does not auto-cast strings to ObjectId, unlike find()
        type: 'expense',
        date: { $gte: start, $lte: end },
      };
      if (b.category !== 'Overall') filter.category = b.category;

      const agg = await Transaction.aggregate([
        { $match: filter },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]);
      const spent = agg.length ? agg[0].total : 0;
      const utilization = b.limit > 0 ? round2((spent / b.limit) * 100) : 0;

      return {
        ...b.toObject(),
        spent: round2(spent),
        remaining: round2(b.limit - spent),
        utilizationPercent: utilization,
        isOverBudget: spent > b.limit,
        isNearLimit: utilization >= b.alertThresholdPercent && spent <= b.limit,
      };
    })
  );

  res.status(200).json({ success: true, data: { budgets: enriched } });
});

// @route   POST /api/budgets
exports.createOrUpdateBudget = catchAsync(async (req, res) => {
  const { period, category = 'Overall', limit, alertThresholdPercent } = req.body;

  const budget = await Budget.findOneAndUpdate(
    { user: req.user.id, period, category },
    { limit, alertThresholdPercent: alertThresholdPercent ?? 80 },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
  );

  res.status(200).json({ success: true, data: { budget } });
});

// @route   DELETE /api/budgets/:id
exports.deleteBudget = catchAsync(async (req, res, next) => {
  const budget = await Budget.findOneAndDelete({ _id: req.params.id, user: req.user.id });
  if (!budget) return next(new AppError('Budget not found.', 404));
  res.status(200).json({ success: true, message: 'Budget deleted.' });
});
