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
| `POST` | `/memories/transcript` | Extract and save caller facts from an English transcript. |
| `POST` | `/memories` | Save a memory: `{ text, tags? }` |
| `GET` | `/memories?limit=` | A user's memories, newest first |
| `GET` | `/memories/search?q=&mode=&limit=` | Text or semantic search of the authenticated user's memories, best match first. Cached in Redis. |
| `GET` | `/health` | Status of the API, MongoDB and Redis |

Send `X-API-Key` on every memory route. Each random key belongs to one user. A missing or unknown key gets HTTP 401. Older clients can include their own `userId`; another user's ID gets HTTP 403. Health checks are public.

Rules enforced on input:

- `userId`: 1–64 letters, numbers, `_` or `-`.
- `text`: required, at most 2000 characters.
- `tags`: optional array of at most 10 strings, each at most 30 characters. Tags are trimmed, lower-cased and de-duplicated.
- `q`: required for search, at most 200 characters.
- `limit`: 1–100, default 20.

Errors always look like `{ "error": { "message": "...", "details": [...] } }`.

## Run it with Docker Compose

```bash
# In a fresh shell, generate a client key and export only its digest to Compose.
export CALLMEMORY_KEY="$(openssl rand -hex 32)"
export API_KEY_OWNERS="user_42:$(printf %s "$CALLMEMORY_KEY" | openssl dgst -sha256 -r | cut -d' ' -f1)"
docker compose up --build -d
```

This starts the API on `http://localhost:3000`, plus MongoDB and Redis. The API
waits for both databases to pass their health checks before it starts. Memories
are kept in the `mongo-data` volume. `docker compose down -v` deletes them.

For repeat runs, keep the client key in your secret store and the ownership mapping in your gitignored `.env`. Separate multiple entries with commas. To revoke a key, remove its entry and recreate the API container. Use HTTPS when exposing the API outside localhost.

## Try it

Save two memories:

```bash
curl -H "X-API-Key: $CALLMEMORY_KEY" -X POST http://localhost:3000/memories \
  -H "Content-Type: application/json" \
  -d '{"userId":"user_42","text":"Prefers to be called after 6pm on weekdays","tags":["schedule","calls"]}'
```

```bash
curl -H "X-API-Key: $CALLMEMORY_KEY" -X POST http://localhost:3000/memories \
  -H "Content-Type: application/json" \
  -d '{"userId":"user_42","text":"Is allergic to peanuts","tags":["health"]}'
```

List the user's memories:

```bash
curl -H "X-API-Key: $CALLMEMORY_KEY" "http://localhost:3000/memories?userId=user_42"
```

Search them. Run this twice: the `X-Cache` header changes from `MISS` to `HIT`.

```bash
curl -i -H "X-API-Key: $CALLMEMORY_KEY" "http://localhost:3000/memories/search?userId=user_42&q=calls"
```

See a validation error:

```bash
curl -H "X-API-Key: $CALLMEMORY_KEY" -X POST http://localhost:3000/memories \
  -H "Content-Type: application/json" \
  -d '{"userId":"bad id","text":""}'
```

Import a transcript, then search for a related concept:

```bash
curl -H "X-API-Key: $CALLMEMORY_KEY" -H 'Content-Type: application/json' \
  -d '{"transcript":"Agent: What should we remember?\nCaller: I am allergic to peanuts. I prefer evening calls."}' \
  http://localhost:3000/memories/transcript
curl -G -H "X-API-Key: $CALLMEMORY_KEY" --data-urlencode 'q=food allergies' \
  --data mode=semantic http://localhost:3000/memories/search
```

The importer accepts up to 16,000 characters. Put each speaker turn on its own line. It recognizes Caller, Customer, Client and User labels, or unlabeled caller speech. It saves matching English first-person statements about preferences, needs, identity and similar facts, preserving the original wording. Questions and other speakers are skipped. Unsupported wording can yield zero results. Reimporting identical facts for the same user returns their existing IDs.

Semantic mode averages pretrained English word embeddings and ranks memories by cosine similarity (minimum 0.45). It includes existing memories and tags. For this small demo it scans the authenticated user's records on each cache miss. The first semantic request loads the local vocabulary. Word order and negation can change a fact's meaning even if the vectors are similar, so read the returned text.

Check health:

```bash
curl http://localhost:3000/health
```

## Run it without Docker for the API

```bash
cp .env.example .env
docker compose up -d mongo redis
# Set API_KEY_OWNERS as above or fill it in .env before startup.
npm ci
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

- **Default text search** uses a MongoDB text index on `text` and `tags`, so it matches whole
  words (with stemming: "calls" matches "call"), not substrings. Results are sorted
  by relevance score.
- **Caching:** search results are cached in Redis for 60 seconds
  (`SEARCH_CACHE_TTL_SECONDS`). Each user has a version number in Redis that is
  part of their cache keys. Saving a memory increases the version, so the
  user's old cached searches are never read again.
- **Redis is optional at runtime.** If Redis is down, the API still starts and
  searches go straight to MongoDB. `/health` reports `"degraded"`.
