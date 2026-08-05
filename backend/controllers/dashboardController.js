const Transaction = require('../models/Transaction');
const Budget = require('../models/Budget');
const { getRangeForPeriod, summarize, round2, startOfMonth, endOfMonth } = require('../utils/financeCalculations');
const { computeFinancialHealthScore } = require('../utils/financialHealthScore');
const { catchAsync } = require('../middleware/errorHandler');

// @route GET /api/dashboard/summary?period=monthly
exports.getSummary = catchAsync(async (req, res) => {
  const period = req.query.period || 'monthly';
  const { start, end } = getRangeForPeriod(period);

  const transactions = await Transaction.find({
    user: req.user.id,
    date: { $gte: start, $lte: end },
  }).sort('-date');

  const { income, expense, savings, cashFlow, budgetUtilization } = summarize(transactions);

  const overallBudget = await Budget.findOne({ user: req.user.id, period, category: 'Overall' });

  // Trailing 3 months of expenses for consistency scoring
  const now = new Date();
  const monthlyExpenseHistory = [];
  for (let i = 2; i >= 0; i--) {
    const ref = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const mStart = startOfMonth(ref);
    const mEnd = endOfMonth(ref);
    const agg = await Transaction.aggregate([
      { $match: { user: req.user._id, type: 'expense', date: { $gte: mStart, $lte: mEnd } } },
      { $group: { _id: null, total: { $sum: '$amount' } } },
    ]);
    monthlyExpenseHistory.push(agg.length ? agg[0].total : 0);
  }

  const health = computeFinancialHealthScore({
    income,
    expense,
    budgetLimit: overallBudget ? overallBudget.limit : null,
    monthlyExpenseHistory,
  });

  const recentTransactions = transactions.slice(0, 8);

  res.status(200).json({
    success: true,
    data: {
      period,
      range: { start, end },
      totals: { income, expense, savings, cashFlow, budgetUtilization },
      remainingBudget: overallBudget ? round2(overallBudget.limit - expense) : null,
      budgetLimit: overallBudget ? overallBudget.limit : null,
      financialHealth: health,
      recentTransactions,
    },
  });
});

// @route GET /api/dashboard/analytics/income-vs-expense?period=monthly&count=6
exports.incomeVsExpense = catchAsync(async (req, res) => {
  const period = req.query.period || 'monthly'; // groups by month or day
  const count = Math.min(parseInt(req.query.count || '6', 10), 24);

  const buckets = buildBuckets(period, count);

  const results = await Promise.all(
    buckets.map(async (b) => {
      const agg = await Transaction.aggregate([
        { $match: { user: req.user._id, date: { $gte: b.start, $lte: b.end } } },
        { $group: { _id: '$type', total: { $sum: '$amount' } } },
      ]);
      const income = agg.find((a) => a._id === 'income')?.total || 0;
      const expense = agg.find((a) => a._id === 'expense')?.total || 0;
      return { label: b.label, income: round2(income), expense: round2(expense), savings: round2(income - expense) };
    })
  );

  res.status(200).json({ success: true, data: { series: results } });
});

// @route GET /api/dashboard/analytics/category-breakdown?type=expense&period=monthly
exports.categoryBreakdown = catchAsync(async (req, res) => {
  const type = req.query.type === 'income' ? 'income' : 'expense';
  const period = req.query.period || 'monthly';
  const { start, end } = getRangeForPeriod(period);

  const agg = await Transaction.aggregate([
    { $match: { user: req.user._id, type, date: { $gte: start, $lte: end } } },
    { $group: { _id: '$category', total: { $sum: '$amount' } } },
    { $sort: { total: -1 } },
  ]);

  res.status(200).json({
    success: true,
    data: { breakdown: agg.map((a) => ({ category: a._id, total: round2(a.total) })) },
  });
});

// @route GET /api/dashboard/analytics/savings-trend?count=6
exports.savingsTrend = catchAsync(async (req, res) => {
  const count = Math.min(parseInt(req.query.count || '6', 10), 24);
  const buckets = buildBuckets('monthly', count);

  const results = await Promise.all(
    buckets.map(async (b) => {
      const agg = await Transaction.aggregate([
        { $match: { user: req.user._id, date: { $gte: b.start, $lte: b.end } } },
        { $group: { _id: '$type', total: { $sum: '$amount' } } },
      ]);
      const income = agg.find((a) => a._id === 'income')?.total || 0;
      const expense = agg.find((a) => a._id === 'expense')?.total || 0;
      return { label: b.label, savings: round2(income - expense) };
    })
  );

  res.status(200).json({ success: true, data: { series: results } });
});

// @route GET /api/dashboard/analytics/budget-utilization
exports.budgetUtilization = catchAsync(async (req, res) => {
  const budgets = await Budget.find({ user: req.user.id });

  const results = await Promise.all(
    budgets.map(async (b) => {
      const { start, end } = getRangeForPeriod(b.period);
      const filter = { user: req.user._id, type: 'expense', date: { $gte: start, $lte: end } };
      if (b.category !== 'Overall') filter.category = b.category;
      const agg = await Transaction.aggregate([
        { $match: filter },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]);
      const spent = agg.length ? agg[0].total : 0;
      return {
        period: b.period,
        category: b.category,
        limit: b.limit,
        spent: round2(spent),
        utilizationPercent: b.limit > 0 ? round2((spent / b.limit) * 100) : 0,
      };
    })
  );

  res.status(200).json({ success: true, data: { utilization: results } });
});

// Helper: builds an array of { label, start, end } buckets for the trailing N months (or days)
function buildBuckets(period, count) {
  const buckets = [];
  const now = new Date();

  if (period === 'daily') {
    for (let i = count - 1; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const start = new Date(d.getFullYear(), d.getMonth(), d.getDate());
      const end = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
      buckets.push({ label: start.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), start, end });
    }
  } else if (period === 'yearly') {
    for (let i = count - 1; i >= 0; i--) {
      const year = now.getFullYear() - i;
      buckets.push({
        label: `${year}`,
        start: new Date(year, 0, 1),
        end: new Date(year, 11, 31, 23, 59, 59, 999),
      });
    }
  } else {
    // monthly (default) and weekly both fall back to monthly buckets for trend charts
    for (let i = count - 1; i >= 0; i--) {
      const ref = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const start = startOfMonth(ref);
      const end = endOfMonth(ref);
      buckets.push({ label: start.toLocaleDateString('en-US', { month: 'short', year: '2-digit' }), start, end });
    }
  }
  return buckets;
}
