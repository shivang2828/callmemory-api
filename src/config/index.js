require('dotenv').config({ quiet: true });

function required(name) {
  const value = process.env[name];
  if (!value) {
    // Fail at startup, not on the first request that needs the value.
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function readApiKeyOwners() {
  const owners = new Map();
  for (const entry of required('API_KEY_OWNERS').split(',')) {
    const match = /^([A-Za-z0-9_-]{1,64}):([a-f0-9]{64})$/.exec(entry.trim());
    if (!match) {
      throw new Error('API_KEY_OWNERS expects comma-separated userId:sha256 entries');
    }

    const [, userId, digest] = match;
    if (owners.has(digest)) {
      throw new Error('Each API key digest must appear only once in API_KEY_OWNERS');
    }
    owners.set(digest, userId);
  }
  return owners;
}

// SHA-256 of "callmemory-demo-key", which is published in the README.
const DEMO_KEY_DIGEST = '63722e653fd8b152e3d78fda5a77f389be2f943d3af745e756951e010bbbec0a';

const config = {
  env: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 3000,
  apiKeyOwners: readApiKeyOwners(),
  mongoUri: required('MONGO_URI'),
  redisUrl: required('REDIS_URL'),
  searchCacheTtlSeconds: Number(process.env.SEARCH_CACHE_TTL_SECONDS) || 60,
};

if (config.apiKeyOwners.has(DEMO_KEY_DIGEST) && config.env !== 'test') {
  // Anyone who has read the README knows this key, so make it hard to miss.
  console.warn('WARNING: the public demo API key is enabled. Set API_KEY_OWNERS to your own keys.');
}

module.exports = config;
