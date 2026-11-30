const { createHash } = require('node:crypto');
const { apiKeyOwners } = require('../config');
const { AppError } = require('./errorHandler');

function authenticate(req, _res, next) {
  const key = req.get('X-API-Key');
  const owner = key && apiKeyOwners.get(createHash('sha256').update(key).digest('hex'));
  if (!owner) throw new AppError(401, 'A valid API key is required');

  // Older clients can still send their own userId during migration.
  for (const supplied of [req.body?.userId, req.query.userId]) {
    if (supplied !== undefined && supplied !== owner) {
      throw new AppError(403, 'This API key cannot access that user');
    }
  }
  req.userId = owner;
  next();
}

module.exports = authenticate;
