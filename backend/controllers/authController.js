const crypto = require('crypto');
const User = require('../models/User');
const Transaction = require('../models/Transaction');
const Budget = require('../models/Budget');
const { catchAsync, AppError } = require('../middleware/errorHandler');
const { sendTokenResponse } = require('../middleware/auth');
const sendEmail = require('../utils/sendEmail');

// @route   POST /api/auth/signup
exports.signup = catchAsync(async (req, res, next) => {
  const { name, email, password } = req.body;

  const existing = await User.findOne({ email });
  if (existing) {
    return next(new AppError('An account with this email already exists.', 409));
  }

  const user = await User.create({ name, email, password });
  sendTokenResponse(user, 201, res);
});

// @route   POST /api/auth/login
exports.login = catchAsync(async (req, res, next) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return next(new AppError('Please provide email and password.', 400));
  }

  const user = await User.findOne({ email }).select('+password');

  if (!user || !(await user.comparePassword(password))) {
    return next(new AppError('Incorrect email or password.', 401));
  }

  if (!user.isActive) {
    return next(new AppError('This account has been deactivated. Contact support.', 403));
  }

  sendTokenResponse(user, 200, res);
});

// @route   POST /api/auth/logout
exports.logout = (req, res) => {
  res.cookie('token', 'loggedout', {
    expires: new Date(Date.now() + 5 * 1000),
    httpOnly: true,
  });
  res.status(200).json({ success: true, message: 'Logged out successfully.' });
};

// @route   GET /api/auth/me
exports.getMe = catchAsync(async (req, res) => {
  res.status(200).json({ success: true, data: { user: req.user } });
});

// @route   POST /api/auth/forgot-password
exports.forgotPassword = catchAsync(async (req, res, next) => {
  const user = await User.findOne({ email: req.body.email });

  // Respond identically whether or not the user exists (prevents user enumeration)
  const genericMessage = 'If an account with that email exists, a reset link has been sent.';

  if (!user) {
    return res.status(200).json({ success: true, message: genericMessage });
  }

  const resetToken = user.createPasswordResetToken();
await user.save({ validateBeforeSave: false });

const resetURL = `${process.env.CLIENT_URL}/reset-password.html?token=${resetToken}`;

console.log("====================================");
console.log("NODE_ENV :", process.env.NODE_ENV);
console.log("CLIENT_URL :", process.env.CLIENT_URL);
console.log("RESET_URL :", resetURL);
console.log("====================================");

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 480px; margin: auto;">
      <h2>BudgetBuddy AI — Password Reset</h2>
      <p>Hi ${user.name},</p>
      <p>We received a request to reset your password. Click the button below to set a new password. This link expires in ${process.env.RESET_TOKEN_EXPIRES_MIN || 30} minutes.</p>
      <p><a href="${resetURL}" style="background:#4F46E5;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;display:inline-block;">Reset Password</a></p>
      <p>If you didn't request this, you can safely ignore this email.</p>
    </div>
  `;

  // Local/dev convenience: if SMTP isn't configured at all, don't fail the
  // request — log the reset link to the server console instead so the flow
  // is fully testable without setting up a real mailbox. This never runs in
  // production (NODE_ENV=production always requires real SMTP).
  const smtpConfigured = process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS;

  if (!smtpConfigured && process.env.NODE_ENV !== 'production') {
    console.warn('\n[DEV] SMTP is not configured — printing password reset link instead of emailing it:');
    console.warn(`[DEV] ${resetURL}\n`);
    return res.status(200).json({ success: true, message: genericMessage });
  }

  try {
    await sendEmail({
      to: user.email,
      subject: 'BudgetBuddy AI — Reset Your Password',
      html,
      text: `Reset your password: ${resetURL} (expires in ${process.env.RESET_TOKEN_EXPIRES_MIN || 30} minutes)`,
    });
    res.status(200).json({ success: true, message: genericMessage });
  } catch (err) {
    // Log the real cause server-side — the client only ever sees the
    // generic message below, but without this you have no way to tell
    // "wrong SMTP password" apart from "SMTP host unreachable" etc.
    console.error('[EMAIL] Failed to send password reset email:', err.message);
    user.passwordResetToken = undefined;
    user.passwordResetExpires = undefined;
    await user.save({ validateBeforeSave: false });
    return next(new AppError('There was an error sending the email. Please try again later.', 500));
  }
});

// @route   PATCH /api/auth/reset-password/:token
exports.resetPassword = catchAsync(async (req, res, next) => {
  const hashedToken = crypto.createHash('sha256').update(req.params.token).digest('hex');

  const user = await User.findOne({
    passwordResetToken: hashedToken,
    passwordResetExpires: { $gt: Date.now() },
  });

  if (!user) {
    return next(new AppError('Token is invalid or has expired.', 400));
  }

  user.password = req.body.password;
  user.passwordResetToken = undefined;
  user.passwordResetExpires = undefined;
  await user.save();

  sendTokenResponse(user, 200, res);
});

// @route   PATCH /api/auth/update-password (while logged in)
exports.updatePassword = catchAsync(async (req, res, next) => {
  const user = await User.findById(req.user.id).select('+password');

  // 400, not 401: the user IS authenticated (passed `protect` already) —
  // this is a validation failure on the confirmation password they typed,
  // not an invalid/expired session. Using 401 here would trip the frontend's
  // generic "session invalid, log the user out" handling and silently bounce
  // them to the login page instead of showing this message inline.
  if (!(await user.comparePassword(req.body.currentPassword))) {
    return next(new AppError('Your current password is incorrect.', 400));
  }

  user.password = req.body.newPassword;
  await user.save();

  sendTokenResponse(user, 200, res);
});

// @route   PATCH /api/auth/update-profile
exports.updateProfile = catchAsync(async (req, res, next) => {
  const allowedFields = ['name', 'currency', 'theme', 'monthlyIncomeGoal'];
  const updates = {};
  allowedFields.forEach((field) => {
    if (req.body[field] !== undefined) updates[field] = req.body[field];
  });

  const user = await User.findByIdAndUpdate(req.user.id, updates, {
    new: true,
    runValidators: true,
  });

  res.status(200).json({ success: true, data: { user } });
});

// @route   DELETE /api/auth/delete-account
// Permanently deletes the user's account and ALL associated data
// (transactions, budgets). Requires the current password as confirmation.
exports.deleteAccount = catchAsync(async (req, res, next) => {
  const { password } = req.body;

  const user = await User.findById(req.user.id).select('+password');
  if (!user) {
    return next(new AppError('User not found.', 404));
  }

  // 400, not 401 — see comment in updatePassword above.
  if (!(await user.comparePassword(password))) {
    return next(new AppError('Incorrect password. Account was not deleted.', 400));
  }

  // Cascade delete all data owned by this user before removing the account itself.
  // Uses Promise.all so partial failures don't leave orphaned records silently.
  await Promise.all([
    Transaction.deleteMany({ user: user._id }),
    Budget.deleteMany({ user: user._id }),
  ]);

  await User.findByIdAndDelete(user._id);

  // Clear the auth cookie so the client is immediately logged out
  res.cookie('token', 'loggedout', {
    expires: new Date(Date.now() + 5 * 1000),
    httpOnly: true,
  });

  res.status(200).json({
    success: true,
    message: 'Your account and all associated data have been permanently deleted.',
  });
});
