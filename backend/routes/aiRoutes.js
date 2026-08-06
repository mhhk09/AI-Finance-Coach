const express = require('express');
const rateLimit = require('express-rate-limit');
const { body } = require('express-validator');
const aiController = require('../controllers/aiController');
const validateRequest = require('../middleware/validate');
const { protect } = require('../middleware/auth');

const router = express.Router();

router.get('/test', (req, res) => {
  res.json({ message: 'AI routes are working' });
});

const aiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 15,
  message: {
    success: false,
    message: 'Too many AI requests. Please slow down.'
  }
});

// First test WITHOUT validation
router.post(
  '/chat',
  protect,
  aiLimiter,
  aiController.chatStream
);

router.post(
  '/insights',
  protect,
  aiLimiter,
  aiController.generateInsights
);

module.exports = router;