const express = require('express');
const dashboardController = require('../controllers/dashboardController');
const { protect } = require('../middleware/auth');

const router = express.Router();

router.use(protect);

router.get('/summary', dashboardController.getSummary);
router.get('/analytics/income-vs-expense', dashboardController.incomeVsExpense);
router.get('/analytics/category-breakdown', dashboardController.categoryBreakdown);
router.get('/analytics/savings-trend', dashboardController.savingsTrend);
router.get('/analytics/budget-utilization', dashboardController.budgetUtilization);

module.exports = router;
