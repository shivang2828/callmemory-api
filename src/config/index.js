require('dotenv').config({ quiet: true });

function required(name) {
  const value = process.env[name];
  if (!value) {
    // Fail at startup, not on the first request that needs the value.
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

const config = {
  env: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 3000,
  mongoUri: required('MONGO_URI'),
  redisUrl: required('REDIS_URL'),
  searchCacheTtlSeconds: Number(process.env.SEARCH_CACHE_TTL_SECONDS) || 60,
};

module.exports = config;
