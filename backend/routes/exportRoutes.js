const express = require('express');
const exportController = require('../controllers/exportController');
const { protect } = require('../middleware/auth');

const router = express.Router();

router.use(protect);

router.get('/csv', exportController.exportCSV);
router.get('/excel', exportController.exportExcel);
router.get('/pdf', exportController.exportPDF);

module.exports = router;
