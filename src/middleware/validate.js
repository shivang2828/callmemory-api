const { AppError } = require('./errorHandler');

const MAX_TEXT_LENGTH = 2000;
const MAX_TAGS = 10;
const MAX_TAG_LENGTH = 30;
const MAX_QUERY_LENGTH = 200;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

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

// POST /memories body: { text, tags? }
function validateCreateMemory(req, _res, next) {
  const body = req.body || {};
  const errors = [];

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
  req.validated = { userId: req.userId, text, tags };
  next();
}

// GET /memories?limit=
function validateListQuery(req, _res, next) {
  const errors = [];
  const limit = parseLimit(req.query.limit, errors);
  failIfErrors(errors);

  // In Express 5 req.query is read-only, so cleaned values go on req.validated.
  req.validated = { userId: req.userId, limit };
  next();
}

// GET /memories/search?q=&mode=&limit=
function validateSearchQuery(req, _res, next) {
  const errors = [];

  const mode = req.query.mode ?? 'text';
  if (!['semantic', 'text'].includes(mode)) errors.push('mode must be text or semantic');
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (!q) {
    errors.push('q is required and must be a non-empty string');
  } else if (q.length > MAX_QUERY_LENGTH) {
    errors.push(`q must be at most ${MAX_QUERY_LENGTH} characters`);
  }

  const limit = parseLimit(req.query.limit, errors);
  failIfErrors(errors);

  req.validated = { userId: req.userId, q, limit, mode };
  next();
}

// POST /memories/transcript body: { transcript }
function validateTranscript(req, _res, next) {
  const transcript = req.body?.transcript;
  if (typeof transcript !== 'string' || !transcript.trim() || transcript.length > 16000) {
    throw new AppError(400, 'transcript must be a non-empty string of at most 16000 characters');
  }
  req.validated = { userId: req.userId, transcript };
  next();
}

// DELETE /memories/:id
function validateMemoryId(req, _res, next) {
  // A MongoDB ObjectId is 24 hex characters. Checking here turns a bad id into
  // a clear 400 instead of a Mongoose CastError (500).
  if (!/^[a-f0-9]{24}$/i.test(req.params.id)) {
    throw new AppError(400, 'id must be a 24-character hex memory id');
  }
  req.validated = { userId: req.userId, id: req.params.id };
  next();
}

module.exports = {
  validateTranscript,
  validateCreateMemory,
  validateListQuery,
  validateSearchQuery,
  validateMemoryId,
};
