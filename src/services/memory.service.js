const { createHash } = require('node:crypto');
const { extractFacts } = require('./transcript.service');
const { embedMemory, rankMemories } = require('./semantic.service');
const { AppError } = require('../middleware/errorHandler');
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
  const embedding = embedMemory({ text, tags });
  const memory = await Memory.create({ userId, text, tags, embedding });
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
        { $setOnInsert: { userId, text, tags: [], embedding: embedMemory({ text }), createdAt: now, updatedAt: now } },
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
    const cursor = Memory.find({ userId })
      .select('+embedding')
      .sort({ createdAt: -1, _id: -1 })
      .lean()
      .cursor();
    const { best, backfill } = await rankMemories(cursor, q, limit);
    // Save vectors computed for memories from before v3, in one round trip.
    if (backfill.length > 0) {
      await Memory.bulkWrite(backfill.map(({ id, embedding }) => ({
        updateOne: { filter: { _id: id }, update: { $set: { embedding } } },
      })));
    }
    docs = best;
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

async function deleteMemory({ userId, id }) {
  // Filtering by userId too means a key can only delete its own memories.
  // Someone else's memory gets the same 404 as a missing one, so the API
  // never reveals that another user's memory exists.
  const { deletedCount } = await Memory.deleteOne({ _id: id, userId });
  if (deletedCount === 0) {
    throw new AppError(404, 'Memory not found');
  }
  // Cached searches may still contain the deleted memory.
  await cache.bumpUserVersion(userId);
}

module.exports = { importTranscript, createMemory, listMemories, searchMemories, deleteMemory };
