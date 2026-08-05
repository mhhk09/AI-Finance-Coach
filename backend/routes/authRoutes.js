const express = require('express');
const { body, param } = require('express-validator');
const rateLimit = require('express-rate-limit');
const authController = require('../controllers/authController');
const validateRequest = require('../middleware/validate');
const { protect } = require('../middleware/auth');

const router = express.Router();

// Stricter rate limit for auth endpoints to slow brute-force attacks
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: { success: false, message: 'Too many attempts. Please try again later.' },
  standardHeaders: true,
  legacyHeaders: false,
});

router.post(
  '/signup',
  authLimiter,
  [
    body('name').trim().isLength({ min: 2, max: 60 }).withMessage('Name must be 2-60 characters.'),
    body('email').isEmail().normalizeEmail().withMessage('A valid email is required.'),
    body('password')
      .isLength({ min: 8 })
      .withMessage('Password must be at least 8 characters.')
      .matches(/\d/)
      .withMessage('Password must contain at least one number.'),
  ],
  validateRequest,
  authController.signup
);

router.post(
  '/login',
  authLimiter,
  [
    body('email').isEmail().normalizeEmail().withMessage('A valid email is required.'),
    body('password').notEmpty().withMessage('Password is required.'),
  ],
  validateRequest,
  authController.login
);

router.post('/logout', authController.logout);

router.post(
  '/forgot-password',
  authLimiter,
  [body('email').isEmail().normalizeEmail().withMessage('A valid email is required.')],
  validateRequest,
  authController.forgotPassword
);

router.patch(
  '/reset-password/:token',
  authLimiter,
  [
    param('token').notEmpty(),
    body('password')
      .isLength({ min: 8 })
      .withMessage('Password must be at least 8 characters.')
      .matches(/\d/)
      .withMessage('Password must contain at least one number.'),
  ],
  validateRequest,
  authController.resetPassword
);

// Protected routes below
router.use(protect);

router.get('/me', authController.getMe);

router.patch(
  '/update-password',
  [
    body('currentPassword').notEmpty().withMessage('Current password is required.'),
    body('newPassword').isLength({ min: 8 }).withMessage('New password must be at least 8 characters.'),
  ],
  validateRequest,
  authController.updatePassword
);

router.patch('/update-profile', authController.updateProfile);

router.delete(
  '/delete-account',
  authLimiter,
  [body('password').notEmpty().withMessage('Password confirmation is required to delete your account.')],
  validateRequest,
  authController.deleteAccount
);

module.exports = router;
