// Required at the top of each test file, before any app code reads the config.
// Tests always use a separate Mongo database and Redis DB 1, so they can wipe
// them safely without touching your dev data. dotenv never overrides these.
process.env.NODE_ENV = 'test';
process.env.MONGO_URI = process.env.TEST_MONGO_URI || 'mongodb://localhost:27017/callmemory_test';
process.env.REDIS_URL = process.env.TEST_REDIS_URL || 'redis://localhost:6379/1';
process.env.SEARCH_CACHE_TTL_SECONDS = '60';

const { randomBytes, createHash } = require('node:crypto');
const keys = { user_1: randomBytes(32).toString('hex'), user_2: randomBytes(32).toString('hex') };
process.env.API_KEY_OWNERS = Object.entries(keys)
  .map(([id, key]) => id + ':' + createHash('sha256').update(key).digest('hex'))
  .join(',');
module.exports = keys;
