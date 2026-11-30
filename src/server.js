const config = require('./config');
const { createApp } = require('./app');
const { connectMongo, disconnectMongo } = require('./config/db');
const { connectRedis, disconnectRedis } = require('./config/redis');
const Memory = require('./models/memory.model');
const { loadModel } = require('./services/semantic.service');

async function start() {
  await connectMongo();
  // Make sure the text index exists before the first search request.
  await Memory.syncIndexes();
  console.log('Connected to MongoDB');

  // Not awaited on purpose. If Redis is down, the client keeps retrying in the
  // background, and awaiting it would stop the API from ever starting.
  // Until Redis is ready, the cache service skips the cache and uses Mongo.
  connectRedis()
    .then(() => console.log('Connected to Redis'))
    .catch((err) => console.error('Could not connect to Redis:', err.message));

  // Load the word vectors (a few seconds) before taking traffic, so the first
  // save or semantic search does not pay that cost.
  loadModel();
  console.log('Loaded word vectors');

  const app = createApp();
  const server = app.listen(config.port, () => {
    console.log(`callmemory-api listening on port ${config.port}`);
  });

  // Docker sends SIGTERM on `docker compose down`. Stop taking new requests,
  // let in-flight ones finish, then close the database connections.
  async function shutdown(signal) {
    console.log(`${signal} received, shutting down`);
    server.close(async () => {
      await Promise.allSettled([disconnectMongo(), disconnectRedis()]);
      process.exit(0);
    });
    // If something hangs, do not wait forever.
    setTimeout(() => process.exit(1), 10000).unref();
  }

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

start().catch((err) => {
  console.error('Failed to start:', err);
  process.exit(1);
});
