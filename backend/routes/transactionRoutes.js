const express = require('express');
const { body, param, query } = require('express-validator');
const transactionController = require('../controllers/transactionController');
const validateRequest = require('../middleware/validate');
const { protect } = require('../middleware/auth');

const router = express.Router();

router.use(protect);

router.get('/meta/categories', transactionController.getCategories);

router.get(
  '/',
  [
    query('type').optional().isIn(['income', 'expense']),
    query('page').optional().isInt({ min: 1 }),
    query('limit').optional().isInt({ min: 1, max: 100 }),
  ],
  validateRequest,
  transactionController.getTransactions
);

router.post(
  '/',
  [
    body('type').isIn(['income', 'expense']).withMessage('Type must be income or expense.'),
    body('amount').isFloat({ gt: 0 }).withMessage('Amount must be greater than 0.'),
    body('category').notEmpty().withMessage('Category is required.'),
    body('date').optional().isISO8601().withMessage('Date must be a valid date.'),
  ],
  validateRequest,
  transactionController.createTransaction
);

router.delete('/bulk', transactionController.bulkDelete);

router
  .route('/:id')
  .get([param('id').isMongoId()], validateRequest, transactionController.getTransaction)
  .patch(
    [
      param('id').isMongoId(),
      body('amount').optional().isFloat({ gt: 0 }),
      body('type').optional().isIn(['income', 'expense']),
    ],
    validateRequest,
    transactionController.updateTransaction
  )
  .delete([param('id').isMongoId()], validateRequest, transactionController.deleteTransaction);

module.exports = router;
