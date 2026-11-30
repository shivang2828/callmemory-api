const { AppError } = require('./errorHandler');

const USER_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
const MAX_TEXT_LENGTH = 2000;
const MAX_TAGS = 10;
const MAX_TAG_LENGTH = 30;
const MAX_QUERY_LENGTH = 200;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

function checkUserId(userId, errors) {
  if (typeof userId !== 'string' || !USER_ID_PATTERN.test(userId)) {
    errors.push('userId is required: 1-64 letters, numbers, "_" or "-"');
  }
}

function parseLimit(rawLimit, errors) {
  if (rawLimit === undefined) return DEFAULT_LIMIT;
  const limit = Number(rawLimit);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_LIMIT) {
    errors.push(`limit must be a whole number from 1 to ${MAX_LIMIT}`);
  }
  return limit;
}

// Collect every problem, then fail once, so the client can fix them all together.
function failIfErrors(errors) {
  if (errors.length > 0) {
    throw new AppError(400, 'Validation failed', errors);
  }
}

// POST /memories body: { userId, text, tags? }
function validateCreateMemory(req, _res, next) {
  const body = req.body || {};
  const errors = [];

  checkUserId(body.userId, errors);

  const text = typeof body.text === 'string' ? body.text.trim() : '';
  if (!text) {
    errors.push('text is required and must be a non-empty string');
  } else if (text.length > MAX_TEXT_LENGTH) {
    errors.push(`text must be at most ${MAX_TEXT_LENGTH} characters`);
  }

  let tags = [];
  if (body.tags !== undefined) {
    if (!Array.isArray(body.tags) || !body.tags.every((t) => typeof t === 'string')) {
      errors.push('tags must be an array of strings');
    } else {
      // Normalise so "Food" and " food " are stored as the same tag.
      tags = [...new Set(body.tags.map((t) => t.trim().toLowerCase()).filter(Boolean))];
      if (tags.length > MAX_TAGS) errors.push(`at most ${MAX_TAGS} tags are allowed`);
      if (tags.some((t) => t.length > MAX_TAG_LENGTH)) {
        errors.push(`each tag must be at most ${MAX_TAG_LENGTH} characters`);
      }
    }
  }

  failIfErrors(errors);

  // Pass on only the fields we checked; anything extra in the body is ignored.
  req.validated = { userId: body.userId, text, tags };
  next();
}

// GET /memories?userId=&limit=
function validateListQuery(req, _res, next) {
  const errors = [];
  checkUserId(req.query.userId, errors);
  const limit = parseLimit(req.query.limit, errors);
  failIfErrors(errors);

  // In Express 5 req.query is read-only, so cleaned values go on req.validated.
  req.validated = { userId: req.query.userId, limit };
  next();
}

// GET /memories/search?userId=&q=&limit=
function validateSearchQuery(req, _res, next) {
  const errors = [];
  checkUserId(req.query.userId, errors);

  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (!q) {
    errors.push('q is required and must be a non-empty string');
  } else if (q.length > MAX_QUERY_LENGTH) {
    errors.push(`q must be at most ${MAX_QUERY_LENGTH} characters`);
  }

  const limit = parseLimit(req.query.limit, errors);
  failIfErrors(errors);

  req.validated = { userId: req.query.userId, q, limit };
  next();
}

module.exports = { validateCreateMemory, validateListQuery, validateSearchQuery };
