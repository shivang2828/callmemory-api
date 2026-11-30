# callmemory-api: notes for AI agents

The shared rules for all of Shivang's repos are in the hub repo:
https://github.com/shivang2828/shivang-preparation/blob/main/AGENTS.md

Follow those rules here too: start-of-session routine, one branch per task,
claim in `docs/TASKS.md` before coding, never commit to `main`, never
force-push, stop on merge conflicts, explain each file to Shivang. This file
only adds what is specific to this repo.

## What this repo is

A demo for the Metaworkers.ai job application. A voice assistant saves facts
from calls ("memories") and later lists or searches them. See `README.md` for
endpoints and curl examples. Keep it to at most 6 endpoints.

## Commands

```bash
docker compose up --build              # full stack: API on :3000, Mongo, Redis (public demo key unless API_KEY_OWNERS is set)
docker compose up -d mongo redis       # just the databases, for dev and tests
cp .env.example .env && npm run dev    # API on your machine with auto-restart
npm test                               # needs Mongo and Redis running
```

Tests use `callmemory_test` in Mongo and Redis DB 1, and wipe both before each
test. They never touch dev data.

## Structure

```
src/config/        index.js (env), db.js (Mongo), redis.js (Redis client)
src/models/        memory.model.js (schema and indexes)
src/middleware/    auth.js (API key), validate.js, errorHandler.js (AppError, notFound, errorHandler)
src/services/      memory.service.js (logic), cache.service.js (Redis helpers),
                   transcript.service.js (fact extraction), semantic.service.js (word vectors)
src/controllers/   memory.controller.js
src/routes/        memory.routes.js, health.routes.js
src/app.js         builds the Express app (tests import this)
src/server.js      connects, listens, shuts down on SIGTERM
tests/             node:test + Supertest, against real Mongo and Redis
```

## Decisions

- **Tests use `node:test`, not Jest.** Jest's sandbox breaks the MongoDB driver
  ("Missing required sub-document 'driver' in the client metadata document").
- **Validation is written by hand** in `src/middleware/validate.js`, so Shivang
  can explain every line. Cleaned values go on `req.validated`, because
  `req.query` is read-only in Express 5.
- **No try/catch in controllers.** Express 5 sends rejected promises to the
  error handler.
- **Redis is optional at runtime.** All Redis calls in `cache.service.js` catch
  their errors and fall back to Mongo. `server.js` does not await the Redis
  connection, or the API would never start while Redis is down.
- **Search cache invalidation uses a per-user version number**
  (`memories:version:<userId>`) that is part of every search cache key. Known
  gap: if Redis is down when a memory is saved, a stale search can be served for
  up to `SEARCH_CACHE_TTL_SECONDS` after Redis returns.
- **Default text search is MongoDB `$text`:** whole words with stemming, not substrings.
- **Memory ownership comes from the API key digest.** Keep the same authenticated user ID through validation, Mongo filters and Redis keys. Any `userId` sent in the body or query is ignored, not checked: there are no older clients to support.
- **Compose falls back to a public demo key** (`callmemory-demo-key`, user `demo_user`) so `docker compose up` works with no setup. `src/config/index.js` logs a warning while it is enabled. Setting `API_KEY_OWNERS` replaces it.
- **Transcript import is extractive.** Preserve supported first-person statements, hash the owner and text for retry-safe IDs, and invalidate searches after writes.
- **Semantic search uses local pretrained English word vectors.** A cursor scans one user's memories on a cache miss. Search mode is part of the cache key.
- **Each memory stores its vector** in `embedding` (101 numbers: 100 dimensions plus the length wink's `cosine()` uses). It is computed on create and transcript import, has `select: false` so normal reads skip it, and `default: undefined` so older memories have no field. Semantic search computes missing vectors and saves them with one `bulkWrite` (backfill), so no migration script is needed. `server.js` loads the model (about 4 s) before listening.
- **`DELETE /memories/:id` filters by `userId` as well as `_id`.** Another user's memory gets the same 404 as a missing one, so the API never confirms it exists. Delete bumps the user's cache version like a save.
- **The API is at its 6-endpoint limit.** Adding an endpoint means removing or merging one.

## Learning notes

Shivang's notes and interview questions for this repo are in the hub:
`shivang-preparation/notes/callmemory-api.md`. Add questions there for any new file.
