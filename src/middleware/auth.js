const { createHash } = require('node:crypto');
const { apiKeyOwners } = require('../config');
const { AppError } = require('./errorHandler');

// The API key alone decides whose memories a request can touch. Any userId in
// the body or query string is ignored, so a caller cannot ask for someone else's data.
function authenticate(req, _res, next) {
  const key = req.get('X-API-Key');
  // We store only SHA-256 digests of keys, so a leaked config does not leak the keys.
  const owner = key && apiKeyOwners.get(createHash('sha256').update(key).digest('hex'));
  if (!owner) throw new AppError(401, 'A valid API key is required');

  req.userId = owner;
  next();
}

module.exports = authenticate;
