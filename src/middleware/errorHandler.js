const config = require('../config');

// An error we throw on purpose, with the HTTP status the client should see.
class AppError extends Error {
  constructor(statusCode, message, details) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
  }
}

function notFound(req, _res, next) {
  next(new AppError(404, `Route not found: ${req.method} ${req.originalUrl}`));
}

// Express knows this is the error handler because it takes 4 arguments.
// Express 5 also sends errors thrown in async handlers here automatically.
// eslint-disable-next-line no-unused-vars
function errorHandler(err, _req, res, _next) {
  // Body was not valid JSON (thrown by express.json()).
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: { message: 'Request body is not valid JSON' } });
  }

  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      error: { message: err.message, ...(err.details && { details: err.details }) },
    });
  }

  // Anything else is a bug or an outage. Log it, but do not leak internals.
  console.error(err);
  const message = config.env === 'production' ? 'Internal server error' : err.message;
  return res.status(500).json({ error: { message } });
}

module.exports = { AppError, notFound, errorHandler };
