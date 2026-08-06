const express = require('express');
const router = express.Router();

router.get('/test', (req, res) => {
  res.json({ message: 'GET test works' });
});

router.post('/chat', (req, res) => {
  res.json({
    success: true,
    message: 'POST /chat reached successfully'
  });
});

module.exports = router;
// const express = require('express');
// const rateLimit = require('express-rate-limit');
// const { body } = require('express-validator');
// const aiController = require('../controllers/aiController');
// const validateRequest = require('../middleware/validate');
// const { protect } = require('../middleware/auth');

// const router = express.Router();
// console.log("✅ aiRoutes.js loaded");
// router.get('/test', (req, res) => {
//   res.json({ message: "AI routes are working" });
// });

// router.use(protect);

// // Throttle AI usage to control cost / abuse
// const aiLimiter = rateLimit({
//   windowMs: 60 * 1000,
//   max: 15,
//   message: { success: false, message: 'Too many AI requests. Please slow down.' },
// });

// router.post(
//   '/chat',
//   aiLimiter,
//   [body('message').trim().notEmpty().withMessage('Message is required.')],
//   validateRequest,
//   aiController.chatStream
// );

// router.post('/insights', aiLimiter, aiController.generateInsights);

// module.exports = router;
