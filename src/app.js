const express = require('express');
const memoryRoutes = require('./routes/memory.routes');
const healthRoutes = require('./routes/health.routes');
const { notFound, errorHandler } = require('./middleware/errorHandler');

// Builds the Express app without starting it, so tests can use it with
// Supertest without opening a real port.
function createApp() {
  const app = express();

  app.disable('x-powered-by');
  // A size limit stops someone from sending a huge body to use up memory.
  app.use(express.json({ limit: '100kb' }));

  app.use('/health', healthRoutes);
  app.use('/memories', memoryRoutes);

  // These two must come last: notFound catches unmatched routes,
  // errorHandler catches every error passed along or thrown above.
  app.use(notFound);
  app.use(errorHandler);

  return app;
}

module.exports = { createApp };
