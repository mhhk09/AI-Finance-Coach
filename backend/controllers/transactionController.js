const Transaction = require('../models/Transaction');
const { catchAsync, AppError } = require('../middleware/errorHandler');

// @route   GET /api/transactions
// Supports: ?type=income|expense  ?category=  ?search=  ?from=  ?to=  ?page=  ?limit=  ?sort=
exports.getTransactions = catchAsync(async (req, res) => {
  const { type, category, search, from, to, page = 1, limit = 20, sort = '-date' } = req.query;

  const filter = { user: req.user.id };
  if (type) filter.type = type;
  if (category) filter.category = category;
  if (from || to) {
    filter.date = {};
    if (from) filter.date.$gte = new Date(from);
    if (to) filter.date.$lte = new Date(to);
  }
  if (search) {
    filter.$or = [
      { description: { $regex: search, $options: 'i' } },
      { category: { $regex: search, $options: 'i' } },
      { tags: { $regex: search, $options: 'i' } },
    ];
  }

  const skip = (Number(page) - 1) * Number(limit);

  const [transactions, total] = await Promise.all([
    Transaction.find(filter).sort(sort).skip(skip).limit(Number(limit)),
    Transaction.countDocuments(filter),
  ]);

  res.status(200).json({
    success: true,
    results: transactions.length,
    total,
    page: Number(page),
    totalPages: Math.ceil(total / Number(limit)),
    data: { transactions },
  });
});

// @route   GET /api/transactions/:id
exports.getTransaction = catchAsync(async (req, res, next) => {
  const transaction = await Transaction.findOne({ _id: req.params.id, user: req.user.id });
  if (!transaction) return next(new AppError('Transaction not found.', 404));
  res.status(200).json({ success: true, data: { transaction } });
});

// @route   POST /api/transactions
exports.createTransaction = catchAsync(async (req, res) => {
  const payload = { ...req.body, user: req.user.id };
  const transaction = await Transaction.create(payload);
  res.status(201).json({ success: true, data: { transaction } });
});

// @route   PATCH /api/transactions/:id
exports.updateTransaction = catchAsync(async (req, res, next) => {
  const transaction = await Transaction.findOneAndUpdate(
    { _id: req.params.id, user: req.user.id },
    req.body,
    { new: true, runValidators: true }
  );
  if (!transaction) return next(new AppError('Transaction not found.', 404));
  res.status(200).json({ success: true, data: { transaction } });
});

// @route   DELETE /api/transactions/:id
exports.deleteTransaction = catchAsync(async (req, res, next) => {
  const transaction = await Transaction.findOneAndDelete({ _id: req.params.id, user: req.user.id });
  if (!transaction) return next(new AppError('Transaction not found.', 404));
  res.status(200).json({ success: true, message: 'Transaction deleted.' });
});

// @route   GET /api/transactions/meta/categories
exports.getCategories = catchAsync(async (req, res) => {
  res.status(200).json({
    success: true,
    data: {
      income: Transaction.INCOME_CATEGORIES,
      expense: Transaction.EXPENSE_CATEGORIES,
    },
  });
});

// @route   DELETE /api/transactions/bulk (body: { ids: [] })
exports.bulkDelete = catchAsync(async (req, res, next) => {
  const { ids } = req.body;
  if (!Array.isArray(ids) || ids.length === 0) {
    return next(new AppError('Provide an array of transaction ids to delete.', 400));
  }
  const result = await Transaction.deleteMany({ _id: { $in: ids }, user: req.user.id });
  res.status(200).json({ success: true, deletedCount: result.deletedCount });
});
