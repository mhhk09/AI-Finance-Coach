const { validationResult } = require('express-validator');
const { AppError } = require('./errorHandler');

/**
 * Runs after express-validator check() chains. Collects any validation
 * errors and forwards a single formatted AppError (400) to the client.
 */
const validateRequest = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    const messages = errors.array().map((e) => e.msg);
    return next(new AppError(messages.join(' | '), 400));
  }
  next();
};

module.exports = validateRequest;
