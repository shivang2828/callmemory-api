# callmemory-api

A small backend that gives a voice assistant a memory. After a call, the
assistant saves the key facts it learned about the caller ("prefers calls after
6pm", "allergic to peanuts"). Before or during the next call, it asks the API
for that user's memories, or searches them for what is relevant right now.

**Stack:** Node.js 22, Express 5, MongoDB 7 (Mongoose), Redis 7 (search cache),
Docker Compose. Tests use Node's built-in test runner and Supertest.

## Endpoints

| Method | Path | What it does |
| ------ | ---- | ------------ |
| `POST` | `/memories` | Save a memory: `{ userId, text, tags? }` |
| `GET` | `/memories?userId=&limit=` | A user's memories, newest first |
| `GET` | `/memories/search?userId=&q=&limit=` | Full-text search of a user's memories, best match first. Cached in Redis. |
| `GET` | `/health` | Status of the API, MongoDB and Redis |

Rules enforced on input:

- `userId`: 1–64 letters, numbers, `_` or `-`.
- `text`: required, at most 2000 characters.
- `tags`: optional array of at most 10 strings, each at most 30 characters. Tags are trimmed, lower-cased and de-duplicated.
- `q`: required for search, at most 200 characters.
- `limit`: 1–100, default 20.

Errors always look like `{ "error": { "message": "...", "details": [...] } }`.

## Run it with Docker Compose

```bash
docker compose up --build
```

This starts the API on `http://localhost:3000`, plus MongoDB and Redis. The API
waits for both databases to pass their health checks before it starts. Memories
are kept in the `mongo-data` volume. `docker compose down -v` deletes them.

## Try it

Save two memories:

```bash
curl -X POST http://localhost:3000/memories \
  -H "Content-Type: application/json" \
  -d '{"userId":"user_42","text":"Prefers to be called after 6pm on weekdays","tags":["schedule","calls"]}'
```

```bash
curl -X POST http://localhost:3000/memories \
  -H "Content-Type: application/json" \
  -d '{"userId":"user_42","text":"Is allergic to peanuts","tags":["health"]}'
```

List the user's memories:

```bash
curl "http://localhost:3000/memories?userId=user_42"
```

Search them. Run this twice: the `X-Cache` header changes from `MISS` to `HIT`.

```bash
curl -i "http://localhost:3000/memories/search?userId=user_42&q=calls"
```

See a validation error:

```bash
curl -X POST http://localhost:3000/memories \
  -H "Content-Type: application/json" \
  -d '{"userId":"bad id","text":""}'
```

Check health:

```bash
curl http://localhost:3000/health
```

## Run it without Docker for the API

```bash
cp .env.example .env
docker compose up -d mongo redis
npm install
npm run dev
```

## Tests

The tests run against real MongoDB and Redis, using a separate `callmemory_test`
database and Redis DB 1, so your dev data is not touched.

```bash
docker compose up -d mongo redis
npm test
```

## How it works

```
src/
  config/       env config (index.js), MongoDB and Redis connections
  models/       Memory schema and indexes
  middleware/   input validation, 404 and central error handler
  services/     business logic (memory.service.js) and Redis cache helpers
  controllers/  turn HTTP requests into service calls
  routes/       URL -> validation -> controller
  app.js        builds the Express app (used by tests)
  server.js     connects to the databases, starts listening, shuts down cleanly
tests/          API tests with Supertest
```

- **Search** uses a MongoDB text index on `text` and `tags`, so it matches whole
  words (with stemming: "calls" matches "call"), not substrings. Results are sorted
  by relevance score.
- **Caching:** search results are cached in Redis for 60 seconds
  (`SEARCH_CACHE_TTL_SECONDS`). Each user has a version number in Redis that is
  part of their cache keys. Saving a memory increases the version, so the
  user's old cached searches are never read again.
- **Redis is optional at runtime.** If Redis is down, the API still starts and
  searches go straight to MongoDB. `/health` reports `"degraded"`.

## Next version

Planned, not built yet:

- **Authentication.** Today any caller can read any `userId`'s memories.
- **Pulling facts out of a raw call transcript automatically.** Today the caller sends the facts.
- **Semantic (meaning-based) search with embeddings,** so "food allergies" finds "allergic to peanuts".
