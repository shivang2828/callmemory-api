const { createClient } = require('redis');
const config = require('./index');

// One shared client for the whole app. Opening a new connection per request
// would be slow and could exhaust Redis connections under load.
const redisClient = createClient({ url: config.redisUrl });

// Without an 'error' listener, a Redis error would crash the Node process.
// Redis is only a cache here, so we log the error and keep serving from Mongo.
redisClient.on('error', (err) => {
  console.error('Redis error:', err.message);
});

async function connectRedis() {
  if (!redisClient.isOpen) {
    await redisClient.connect();
  }
  return redisClient;
}

async function disconnectRedis() {
  if (redisClient.isOpen) {
    await redisClient.quit();
  }
}

module.exports = { redisClient, connectRedis, disconnectRedis };
