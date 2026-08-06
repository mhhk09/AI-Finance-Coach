// const aiRoutes = require('./routes/aiRoutes');
require('dotenv').config();
// require('dotenv').config();

// console.log("================================");
// console.log("NODE_ENV =", process.env.NODE_ENV);
// console.log("CLIENT_URL =", process.env.CLIENT_URL);
// console.log("MONGO_URI =", process.env.MONGO_URI);
// console.log("SMTP_HOST =", process.env.SMTP_HOST);
// console.log("================================");
// console.log("NODE_ENV =", process.env.NODE_ENV);
// console.log("CLIENT_URL =", process.env.CLIENT_URL);

// console.log("MONGO_URI =", process.env.MONGO_URI);
// console.log("__dirname =", __dirname);

const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const compression = require('compression');
const cookieParser = require('cookie-parser');
const mongoSanitize = require('express-mongo-sanitize');
const xss = require('xss-clean');
const rateLimit = require('express-rate-limit');

const connectDB = require('./config/db');
const { globalErrorHandler, AppError } = require('./middleware/errorHandler');

// Routes
const authRoutes = require('./routes/authRoutes');
const transactionRoutes = require('./routes/transactionRoutes');
const budgetRoutes = require('./routes/budgetRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');
const aiRoutes = require('./routes/aiRoutes');
const exportRoutes = require('./routes/exportRoutes');

const app = express();
app.get('/api/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'BudgetBuddy AI Backend is running',
    environment: process.env.NODE_ENV,
    timestamp: new Date().toISOString()
  });
});

// Connect to database
connectDB();

// ===== SECURITY MIDDLEWARE =====
app.set('trust proxy', 1); // needed behind AWS ELB/App Runner for correct client IPs & secure cookies

app.use(
  helmet({
    contentSecurityPolicy: false, // frontend is served separately / static served below with its own CSP if needed
  })
);

app.use(
  cors({
    origin: process.env.CLIENT_URL || true,
    credentials: true,
  })
);

app.use(mongoSanitize()); // strips $ and . operators from req.body/query/params to prevent NoSQL injection
app.use(xss()); // sanitizes user input from malicious HTML/JS

// Global rate limiter (auth & AI routes have their own stricter limits)
const globalLimiter = rateLimit({
  windowMs: (parseInt(process.env.RATE_LIMIT_WINDOW_MIN, 10) || 15) * 60 * 1000,
  max: parseInt(process.env.RATE_LIMIT_MAX, 10) || 200,
  standardHeaders: true,
  legacyHeaders: false,
});
app.use('/api', globalLimiter);

// ===== GENERAL MIDDLEWARE =====
app.use(compression());
app.use(cookieParser());
app.use(express.json({ limit: '10kb' })); // limit body size to mitigate DoS payloads
app.use(express.urlencoded({ extended: true, limit: '10kb' }));

if (process.env.NODE_ENV !== 'production') {
  app.use(morgan('dev'));
} else {
  app.use(morgan('combined'));
}

// ===== HEALTH CHECK (used by Docker/AWS load balancer) =====
app.get('/health', (req, res) => {
  res.status(200).json({ status: 'ok', timestamp: new Date().toISOString() });
});

// ===== API ROUTES =====
app.use('/api/auth', authRoutes);
app.use('/api/transactions', transactionRoutes);
app.use('/api/budgets', budgetRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/export', exportRoutes);

// ===== SERVE FRONTEND STATIC FILES (single-container deployment) =====
const frontendPath = path.join(__dirname, '..', 'frontend');
app.use(express.static(frontendPath));

// This is a traditional multi-page app (every screen is its own real .html
// file already served above by express.static), NOT a single-page app with
// client-side routing. So unlike SPA boilerplate, we must NOT fall back to
// index.html for every unmatched path — doing so silently serves HTML (200,
// text/html) in place of missing assets like /vendor/chart.umd.min.js or a
// mistyped image/script path, which browsers then refuse to execute
// ("Refused to execute script... MIME type is not executable") and which
// masks genuine 404s in production logs. Instead:
//   - Requests that look like a file (have an extension, e.g. .js/.css/.png)
//     and weren't found by express.static above get a real 404.
//   - Extension-less requests (e.g. someone visits "/dashboard" without
//     ".html") are redirected to root, since this app doesn't do pretty URLs.
app.get('*', (req, res, next) => {
  if (req.originalUrl.startsWith('/api')) {
    return next(new AppError(`Cannot find ${req.originalUrl} on this server.`, 404));
  }

  const looksLikeFile = /\.[a-zA-Z0-9]+$/.test(req.path);
  if (looksLikeFile) {
    return next(new AppError(`Not found: ${req.originalUrl}`, 404));
  }
  res.sendFile(path.join(frontendPath, 'index.html'), (err) => {
    if (err) next(err);
  });
});

// ===== GLOBAL ERROR HANDLER (must be last) =====
app.use(globalErrorHandler);

// ===== START SERVER =====
const PORT = process.env.PORT || 5000;
const server = app.listen(PORT, () => {
  console.log(`[SERVER] BudgetBuddy AI running in ${process.env.NODE_ENV || 'development'} mode on port ${PORT}`);
});

// Graceful shutdown & crash safety
process.on('unhandledRejection', (err) => {
  console.error('UNHANDLED REJECTION! 💥 Shutting down...', err.name, err.message);
  server.close(() => process.exit(1));
});

process.on('SIGTERM', () => {
  console.log('SIGTERM received. Shutting down gracefully...');
  server.close(() => console.log('Process terminated.'));
});

module.exports = app;
