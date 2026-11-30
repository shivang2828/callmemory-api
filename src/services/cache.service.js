const { redisClient } = require('../config/redis');
const config = require('../config');

// Every function here swallows Redis errors on purpose. Redis is only a cache:
// if it is down, search should still work by going straight to MongoDB.

async function getJson(key) {
  if (!redisClient.isReady) return null;
  try {
    const value = await redisClient.get(key);
    return value ? JSON.parse(value) : null;
  } catch (err) {
    console.error('Cache read failed:', err.message);
    return null;
  }
}

async function setJson(key, value, ttlSeconds = config.searchCacheTtlSeconds) {
  if (!redisClient.isReady) return;
  try {
    // EX sets an expiry, so stale entries clean themselves up.
    await redisClient.set(key, JSON.stringify(value), { EX: ttlSeconds });
  } catch (err) {
    console.error('Cache write failed:', err.message);
  }
}

// Each user has a version number that goes into their search cache keys.
// Saving a new memory bumps the version, so old cached searches are never read
// again (and expire on their own). This avoids scanning Redis to delete keys.
function userVersionKey(userId) {
  return `memories:version:${userId}`;
}

async function getUserVersion(userId) {
  if (!redisClient.isReady) return '0';
  try {
    return (await redisClient.get(userVersionKey(userId))) || '0';
  } catch (err) {
    console.error('Cache read failed:', err.message);
    return '0';
  }
}

async function bumpUserVersion(userId) {
  if (!redisClient.isReady) return;
  try {
    await redisClient.incr(userVersionKey(userId));
  } catch (err) {
    console.error('Cache invalidation failed:', err.message);
  }
}

module.exports = { getJson, setJson, getUserVersion, bumpUserVersion };
