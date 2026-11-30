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

function saveMemory(body) {
  return request(app).post('/memories').set('X-API-Key', keys[body.userId] || keys.user_1).send(body);
}

function search(query) {
  return request(app).get('/memories/search').set('X-API-Key', keys.user_1).query(query);
}

describe('POST /memories', () => {
  it('saves a memory and returns it with 201', async () => {
    const res = await saveMemory({
      userId: 'user_1',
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
    await saveMemory({ userId: 'user_1', text: 'First fact' });
    await saveMemory({ userId: 'user_1', text: 'Second fact' });
    await saveMemory({ userId: 'user_2', text: 'Other user fact' });

    const res = await request(app).get('/memories').set('X-API-Key', keys.user_1).query({ userId: 'user_1' });

    assert.equal(res.status, 200);
    assert.equal(res.body.count, 2);
    assert.deepEqual(
      res.body.memories.map((m) => m.text),
      ['Second fact', 'First fact']
    );
  });

  it('respects limit and rejects an invalid one', async () => {
    await saveMemory({ userId: 'user_1', text: 'One' });
    await saveMemory({ userId: 'user_1', text: 'Two' });

    const ok = await request(app).get('/memories').set('X-API-Key', keys.user_1).query({ userId: 'user_1', limit: 1 });
    assert.equal(ok.body.count, 1);

    const bad = await request(app).get('/memories').set('X-API-Key', keys.user_1).query({ userId: 'user_1', limit: 500 });
    assert.equal(bad.status, 400);
  });

  it('requires an API key', async () => {
    const res = await request(app).get('/memories');
    assert.equal(res.status, 401);
  });
});

describe('GET /memories/search', () => {
  beforeEach(async () => {
    await saveMemory({ userId: 'user_1', text: 'Allergic to peanuts', tags: ['health'] });
    await saveMemory({ userId: 'user_1', text: 'Daughter is called Maya', tags: ['family'] });
    await saveMemory({ userId: 'user_2', text: 'Also allergic to peanuts' });
  });

  it('finds matching memories for that user only', async () => {
    const res = await search({ userId: 'user_1', q: 'peanuts' });

    assert.equal(res.status, 200);
    assert.equal(res.body.count, 1);
    assert.equal(res.body.memories[0].text, 'Allergic to peanuts');
    assert.ok(res.body.memories[0].score > 0);
  });

  it('matches on tags too', async () => {
    const res = await search({ userId: 'user_1', q: 'family' });
    assert.deepEqual(
      res.body.memories.map((m) => m.text),
      ['Daughter is called Maya']
    );
  });

  it('serves the second identical search from the Redis cache', async () => {
    const query = { userId: 'user_1', q: 'peanuts' };

    const first = await search(query);
    const second = await search(query);

    assert.equal(first.headers['x-cache'], 'MISS');
    assert.equal(second.headers['x-cache'], 'HIT');
    assert.deepEqual(second.body, first.body);
  });

  it('does not return stale results after a new memory is saved', async () => {
    const query = { userId: 'user_1', q: 'peanuts' };
    await search(query);

    await saveMemory({ userId: 'user_1', text: 'Brother also hates peanuts' });
    const res = await search(query);

    assert.equal(res.headers['x-cache'], 'MISS');
    assert.equal(res.body.count, 2);
  });

  it('requires q', async () => {
    const res = await search({ userId: 'user_1' });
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

  it('denies attempts to override key ownership on writes, reads and imports', async () => {
    const foreign = { userId: 'user_2' };
    const calls = [
      request(app).post('/memories').send({ ...foreign, text: 'Test' }),
      request(app).get('/memories').query(foreign),
      request(app).get('/memories/search').query({ ...foreign, q: 'test' }),
      request(app).post('/memories/transcript').send({ ...foreign, transcript: 'I prefer email.' }),
    ];
    for (const call of calls) assert.equal((await call.set('X-API-Key', keys.user_1)).status, 403);
    assert.equal(await Memory.countDocuments(), 0);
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
