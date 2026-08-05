const express = require('express');
const { body, param } = require('express-validator');
const budgetController = require('../controllers/budgetController');
const validateRequest = require('../middleware/validate');
const { protect } = require('../middleware/auth');

const router = express.Router();

router.use(protect);

router.get('/', budgetController.getBudgets);

router.post(
  '/',
  [
    body('period').isIn(['daily', 'weekly', 'monthly', 'yearly']).withMessage('Invalid period.'),
    body('limit').isFloat({ min: 0 }).withMessage('Limit must be a non-negative number.'),
    body('category').optional().isString(),
    body('alertThresholdPercent').optional().isInt({ min: 1, max: 100 }),
  ],
  validateRequest,
  budgetController.createOrUpdateBudget
);

router.delete('/:id', [param('id').isMongoId()], validateRequest, budgetController.deleteBudget);

module.exports = router;
