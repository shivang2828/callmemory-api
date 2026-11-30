const Memory = require('../models/memory.model');
const cache = require('./cache.service');

// The shape the API returns. Keeping it in one place means the response
// does not change if we rename or add internal fields in Mongo.
function toResponse(doc) {
  const memory = {
    id: doc._id.toString(),
    userId: doc.userId,
    text: doc.text,
    tags: doc.tags,
    createdAt: doc.createdAt,
  };
  if (doc.score !== undefined) memory.score = doc.score;
  return memory;
}

async function createMemory({ userId, text, tags }) {
  const memory = await Memory.create({ userId, text, tags });
  // This user's cached searches may now be missing the new memory.
  await cache.bumpUserVersion(userId);
  return toResponse(memory);
}

async function listMemories({ userId, limit }) {
  const docs = await Memory.find({ userId })
    .sort({ createdAt: -1 })
    .limit(limit)
    // lean() returns plain objects instead of Mongoose documents: faster, read-only.
    .lean();
  return docs.map(toResponse);
}

// Returns { memories, cacheHit } so the controller can report HIT or MISS.
async function searchMemories({ userId, q, limit }) {
  const version = await cache.getUserVersion(userId);
  const cacheKey = `memories:search:${userId}:v${version}:${limit}:${q.toLowerCase()}`;

  const cached = await cache.getJson(cacheKey);
  if (cached) {
    return { memories: cached, cacheHit: true };
  }

  const docs = await Memory.find(
    { userId, $text: { $search: q } },
    { score: { $meta: 'textScore' } }
  )
    .sort({ score: { $meta: 'textScore' }, createdAt: -1 })
    .limit(limit)
    .lean();

  const memories = docs.map(toResponse);
  await cache.setJson(cacheKey, memories);
  return { memories, cacheHit: false };
}

module.exports = { createMemory, listMemories, searchMemories };
