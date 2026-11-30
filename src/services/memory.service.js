const { createHash } = require('node:crypto');
const { extractFacts } = require('./transcript.service');
const { rankMemories } = require('./semantic.service');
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

async function importTranscript({ userId, transcript }) {
  const facts = extractFacts(transcript);
  const memories = [];
  try {
    for (const text of facts) {
      // A retry after a partial import finds the same per-user fact.
      const id = createHash('sha256').update(JSON.stringify([userId, text])).digest('hex').slice(0, 24);
      const now = new Date();
      const memory = await Memory.findOneAndUpdate(
        { _id: id },
        { $setOnInsert: { userId, text, tags: [], createdAt: now, updatedAt: now } },
        { upsert: true, returnDocument: 'after', timestamps: false }
      );
      if (memory.userId !== userId || memory.text !== text) {
        throw new Error('Transcript fact identifier collision');
      }
      memories.push(toResponse(memory));
    }
  } finally {
    if (facts.length) await cache.bumpUserVersion(userId);
  }
  return memories;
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
async function searchMemories({ userId, q, limit, mode }) {
  const version = await cache.getUserVersion(userId);
  const cacheKey = `memories:search:${mode}:${userId}:v${version}:${limit}:${q.toLowerCase()}`;

  const cached = await cache.getJson(cacheKey);
  if (cached) {
    return { memories: cached, cacheHit: true };
  }

  let docs;
  if (mode === 'semantic') {
    const cursor = Memory.find({ userId }).sort({ createdAt: -1, _id: -1 }).lean().cursor();
    docs = await rankMemories(cursor, q, limit);
  } else {
    docs = await Memory.find(
      { userId, $text: { $search: q } },
      { score: { $meta: 'textScore' } }
    )
      .sort({ score: { $meta: 'textScore' }, createdAt: -1 })
      .limit(limit)
      .lean();
  }

  const memories = docs.map(toResponse);
  await cache.setJson(cacheKey, memories);
  return { memories, cacheHit: false };
}

module.exports = { importTranscript, createMemory, listMemories, searchMemories };
