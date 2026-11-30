const keys = require('./setup-env');
const { describe, it, before, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const mongoose = require('mongoose');
const { createApp } = require('../src/app');
const { connectMongo, disconnectMongo } = require('../src/config/db');
const { redisClient, connectRedis, disconnectRedis } = require('../src/config/redis');
const Memory = require('../src/models/memory.model');

// Needs MongoDB and Redis running: `docker compose up -d mongo redis`.
const app = createApp();

before(async () => {
  await connectMongo();
  await connectRedis();
});

beforeEach(async () => {
  await mongoose.connection.dropDatabase();
  await Memory.syncIndexes();
  await redisClient.flushDb();
});

after(async () => {
  await disconnectMongo();
  await disconnectRedis();
});

// The API key decides the user, so tests pick the user by picking the key.
function saveMemory(body, user = 'user_1') {
  return request(app).post('/memories').set('X-API-Key', keys[user]).send(body);
}

function search(query) {
  return request(app).get('/memories/search').set('X-API-Key', keys.user_1).query(query);
}

describe('POST /memories', () => {
  it('saves a memory and returns it with 201', async () => {
    const res = await saveMemory({
      text: 'Prefers calls after 6pm',
      tags: ['Schedule', ' schedule ', 'calls'],
    });

    assert.equal(res.status, 201);
    assert.equal(res.body.memory.userId, 'user_1');
    assert.equal(res.body.memory.text, 'Prefers calls after 6pm');
    // Tags are trimmed, lower-cased and de-duplicated.
    assert.deepEqual(res.body.memory.tags, ['schedule', 'calls']);
    assert.ok(res.body.memory.id);
    assert.ok(res.body.memory.createdAt);
    assert.equal(await Memory.countDocuments(), 1);
  });

  it('returns 400 with every validation error at once', async () => {
    const res = await saveMemory({ text: '   ', tags: 'not-an-array' });

    assert.equal(res.status, 400);
    assert.equal(res.body.error.message, 'Validation failed');
    assert.equal(res.body.error.details.length, 2);
    assert.equal(await Memory.countDocuments(), 0);
  });

  it('returns 400 for malformed JSON', async () => {
    const res = await request(app)
      .post('/memories')
      .set('Content-Type', 'application/json')
      .send('{"userId": ');

    assert.equal(res.status, 400);
    assert.equal(res.body.error.message, 'Request body is not valid JSON');
  });
});

describe('GET /memories', () => {
  it("returns only that user's memories, newest first", async () => {
    await saveMemory({ text: 'First fact' });
    await saveMemory({ text: 'Second fact' });
    await saveMemory({ text: 'Other user fact' }, 'user_2');

    const res = await request(app).get('/memories').set('X-API-Key', keys.user_1);

    assert.equal(res.status, 200);
    assert.equal(res.body.count, 2);
    assert.deepEqual(
      res.body.memories.map((m) => m.text),
      ['Second fact', 'First fact']
    );
  });

  it('respects limit and rejects an invalid one', async () => {
    await saveMemory({ text: 'One' });
    await saveMemory({ text: 'Two' });

    const ok = await request(app).get('/memories').set('X-API-Key', keys.user_1).query({ limit: 1 });
    assert.equal(ok.body.count, 1);

    const bad = await request(app).get('/memories').set('X-API-Key', keys.user_1).query({ limit: 500 });
    assert.equal(bad.status, 400);
  });

  it('requires an API key', async () => {
    const res = await request(app).get('/memories');
    assert.equal(res.status, 401);
  });
});

describe('GET /memories/search', () => {
  beforeEach(async () => {
    await saveMemory({ text: 'Allergic to peanuts', tags: ['health'] });
    await saveMemory({ text: 'Daughter is called Maya', tags: ['family'] });
    await saveMemory({ text: 'Also allergic to peanuts' }, 'user_2');
  });

  it('finds matching memories for that user only', async () => {
    const res = await search({ q: 'peanuts' });

    assert.equal(res.status, 200);
    assert.equal(res.body.count, 1);
    assert.equal(res.body.memories[0].text, 'Allergic to peanuts');
    assert.ok(res.body.memories[0].score > 0);
  });

  it('matches on tags too', async () => {
    const res = await search({ q: 'family' });
    assert.deepEqual(
      res.body.memories.map((m) => m.text),
      ['Daughter is called Maya']
    );
  });

  it('serves the second identical search from the Redis cache', async () => {
    const query = { q: 'peanuts' };

    const first = await search(query);
    const second = await search(query);

    assert.equal(first.headers['x-cache'], 'MISS');
    assert.equal(second.headers['x-cache'], 'HIT');
    assert.deepEqual(second.body, first.body);
  });

  it('does not return stale results after a new memory is saved', async () => {
    const query = { q: 'peanuts' };
    await search(query);

    await saveMemory({ text: 'Brother also hates peanuts' });
    const res = await search(query);

    assert.equal(res.headers['x-cache'], 'MISS');
    assert.equal(res.body.count, 2);
  });

  it('requires q', async () => {
    const res = await search({});
    assert.equal(res.status, 400);
  });
});

describe('health and unknown routes', () => {
  it('GET /health reports Mongo and Redis as up', async () => {
    const res = await request(app).get('/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'ok');
    assert.equal(res.body.mongo, 'up');
    assert.equal(res.body.redis, 'up');
  });

  it('returns 404 JSON for an unknown route', async () => {
    const res = await request(app).get('/nope');
    assert.equal(res.status, 404);
    assert.match(res.body.error.message, /Route not found/);
  });
});

describe('authenticated memories', () => {
  it('rejects missing or unknown keys on every memory route', async () => {
    for (const key of ['', 'invalid']) {
      const calls = [
        request(app).post('/memories'), request(app).get('/memories'),
        request(app).get('/memories/search'), request(app).post('/memories/transcript'),
      ];
      for (const call of calls) assert.equal((await call.set('X-API-Key', key)).status, 401);
    }
  });

  it('ignores any userId in the request and uses the key owner', async () => {
    const foreign = { userId: 'user_2' };
    await saveMemory({ text: 'Secret of user 2' }, 'user_2');

    const saved = await saveMemory({ ...foreign, text: 'Saved with user_1 key' });
    assert.equal(saved.status, 201);
    assert.equal(saved.body.memory.userId, 'user_1');

    const list = await request(app).get('/memories').set('X-API-Key', keys.user_1).query(foreign);
    assert.deepEqual(list.body.memories.map((m) => m.text), ['Saved with user_1 key']);

    const found = await search({ ...foreign, q: 'secret' });
    assert.equal(found.body.count, 0);

    const imported = await request(app).post('/memories/transcript').set('X-API-Key', keys.user_1)
      .send({ ...foreign, transcript: 'I prefer email.' });
    assert.equal(imported.body.memories[0].userId, 'user_1');
    assert.equal(await Memory.countDocuments({ userId: 'user_2' }), 1);
  });

  it('imports caller facts once across retries and preserves negative statements', async () => {
    const transcript = 'Agent: I prefer text.\nCaller: I am not allergic to peanuts. I prefer email.\nAgent: I need help.';
    function send() {
      return request(app).post('/memories/transcript').set('X-API-Key', keys.user_1).send({ transcript });
    }
    await search({ q: 'peanuts' });
    const [first, simultaneous] = await Promise.all([send(), send()]);
    assert.equal(simultaneous.status, 200);
    assert.equal(first.status, 200);
    assert.deepEqual(first.body.memories.map(m => m.text), ['I am not allergic to peanuts.', 'I prefer email.']);
    assert.deepEqual((await send()).body, first.body);
    assert.equal(await Memory.countDocuments({ userId: 'user_1' }), 2);
    assert.equal((await search({ q: 'peanuts' })).body.count, 1);
  });

  it('rejects invalid input and returns zero for a transcript without facts', async () => {
    for (const transcript of ['', null, 'a'.repeat(16001)]) {
      const res = await request(app).post('/memories/transcript').set('X-API-Key', keys.user_1).send({ transcript });
      assert.equal(res.status, 400);
    }
    const res = await request(app).post('/memories/transcript').set('X-API-Key', keys.user_1)
      .send({ transcript: 'Agent: I prefer email.\nCaller: I need to call back?' });
    assert.deepEqual(res.body, { count: 0, memories: [] });
    assert.equal((await search({ q: 'test', mode: 'wrong' })).status, 400);
  });

  it('finds a paraphrase in older records and isolates cached results by owner and mode', async () => {
    await Memory.create({ userId: 'user_1', text: 'Allergic to peanuts' });
    await saveMemory({ text: 'Prefers evening appointments' });
    const query = { q: 'food allergies', mode: 'semantic', limit: 1 };
    const first = await search(query);
    assert.equal(first.status, 200);
    assert.equal(first.body.memories[0].text, 'Allergic to peanuts');
    assert.equal((await search(query)).headers['x-cache'], 'HIT');
    const other = await request(app).get('/memories/search').set('X-API-Key', keys.user_2).query(query);
    assert.equal(other.headers['x-cache'], 'MISS');
    assert.equal(other.body.count, 0);
    assert.equal((await search({ ...query, mode: 'text' })).headers['x-cache'], 'MISS');
    await saveMemory({ text: 'Food allergies include shellfish' });
    assert.equal((await search(query)).headers['x-cache'], 'MISS');
  });
});

describe('DELETE /memories/:id', () => {
  function remove(id, user = 'user_1') {
    return request(app).delete(`/memories/${id}`).set('X-API-Key', keys[user]);
  }

  it('deletes your own memory with 204 and it disappears from the list', async () => {
    const saved = await saveMemory({ text: 'Lives in Pune' });

    const res = await remove(saved.body.memory.id);
    assert.equal(res.status, 204);
    assert.equal(res.text, '');

    const list = await request(app).get('/memories').set('X-API-Key', keys.user_1);
    assert.equal(list.body.count, 0);
  });

  it("returns 404 for someone else's memory and leaves it in place", async () => {
    const saved = await saveMemory({ text: 'Belongs to user 2' }, 'user_2');

    const res = await remove(saved.body.memory.id, 'user_1');
    assert.equal(res.status, 404);
    assert.equal(await Memory.countDocuments({ userId: 'user_2' }), 1);
  });

  it('returns 404 for a memory that does not exist and 400 for a bad id', async () => {
    assert.equal((await remove('0123456789abcdef01234567')).status, 404);
    assert.equal((await remove('not-an-id')).status, 400);
  });

  it('requires an API key', async () => {
    const saved = await saveMemory({ text: 'Keep me' });
    const res = await request(app).delete(`/memories/${saved.body.memory.id}`);
    assert.equal(res.status, 401);
    assert.equal(await Memory.countDocuments(), 1);
  });

  it('removes the memory from cached searches', async () => {
    const saved = await saveMemory({ text: 'Allergic to peanuts' });
    const query = { q: 'peanuts' };
    assert.equal((await search(query)).body.count, 1);

    await remove(saved.body.memory.id);
    const res = await search(query);

    assert.equal(res.headers['x-cache'], 'MISS');
    assert.equal(res.body.count, 0);
  });

  it('can delete a memory imported from a transcript', async () => {
    const imported = await request(app).post('/memories/transcript').set('X-API-Key', keys.user_1)
      .send({ transcript: 'Caller: I prefer email.' });

    const res = await remove(imported.body.memories[0].id);
    assert.equal(res.status, 204);
    assert.equal(await Memory.countDocuments(), 0);
  });
});

describe('stored embeddings', () => {
  async function storedEmbedding(id) {
    const doc = await Memory.findById(id).select('+embedding').lean();
    return doc.embedding;
  }

  it('saves a vector with each new memory but never returns it', async () => {
    const saved = await saveMemory({ text: 'Allergic to peanuts', tags: ['health'] });
    assert.equal(saved.body.memory.embedding, undefined);
    assert.equal((await storedEmbedding(saved.body.memory.id)).length, 101);

    const imported = await request(app).post('/memories/transcript').set('X-API-Key', keys.user_1)
      .send({ transcript: 'Caller: I prefer email.' });
    assert.equal((await storedEmbedding(imported.body.memories[0].id)).length, 101);

    const list = await request(app).get('/memories').set('X-API-Key', keys.user_1);
    assert.ok(list.body.memories.every((m) => m.embedding === undefined));
    const found = await search({ q: 'food allergies', mode: 'semantic' });
    assert.ok(found.body.memories.every((m) => m.embedding === undefined));
  });

  it('backfills the vector of a memory saved before v3 on the first semantic search', async () => {
    // Inserted directly, without a vector, like a memory saved by v2.
    const old = await Memory.create({ userId: 'user_1', text: 'Allergic to peanuts' });
    assert.equal(await storedEmbedding(old._id), undefined);

    const res = await search({ q: 'food allergies', mode: 'semantic' });

    assert.equal(res.body.memories[0].text, 'Allergic to peanuts');
    assert.equal((await storedEmbedding(old._id)).length, 101);
  });
});
