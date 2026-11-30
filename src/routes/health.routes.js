const express = require('express');
const mongoose = require('mongoose');
const { redisClient } = require('../config/redis');

const router = express.Router();

// Used by Docker and load balancers to decide if this instance can take traffic.
router.get('/', async (_req, res) => {
  // readyState 1 means "connected".
  const mongoOk = mongoose.connection.readyState === 1;

  let redisOk = false;
  try {
    redisOk = redisClient.isReady && (await redisClient.ping()) === 'PONG';
  } catch {
    redisOk = false;
  }

  // Mongo is required. Redis is only a cache, so without it we are "degraded"
  // but still able to serve requests.
  let status = 'ok';
  if (!mongoOk) status = 'down';
  else if (!redisOk) status = 'degraded';

  res.status(mongoOk ? 200 : 503).json({
    status,
    mongo: mongoOk ? 'up' : 'down',
    redis: redisOk ? 'up' : 'down',
    uptimeSeconds: Math.round(process.uptime()),
  });
});

module.exports = router;
