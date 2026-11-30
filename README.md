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
| `DELETE` | `/memories/:id` | Forget one memory. `204` on success, `404` if it does not exist or is not yours. |
| `GET` | `/health` | Status of the API, MongoDB and Redis |

Send `X-API-Key` on every memory route. Each key belongs to one user, and the key alone decides whose memories you read and write. A `userId` in the body or query string is ignored. A missing or unknown key gets HTTP 401. `/health` is public.

Rules enforced on input:

- `transcript`: required for import, at most 16,000 characters.
- `text`: required, at most 2000 characters.
- `tags`: optional array of at most 10 strings, each at most 30 characters. Tags are trimmed, lower-cased and de-duplicated.
- `q`: required for search, at most 200 characters.
- `mode`: `text` (default) or `semantic`.
- `limit`: 1–100, default 20.

Errors always look like `{ "error": { "message": "...", "details": [...] } }`.

## Run it with Docker Compose

```bash
docker compose up --build -d
export CALLMEMORY_KEY=callmemory-demo-key
```

This starts the API on `http://localhost:3000`, plus MongoDB and Redis. The API
waits for both databases to pass their health checks before it starts. Memories
are kept in the `mongo-data` volume. `docker compose down -v` deletes them.

With no configuration, the API accepts one **public demo key**,
`callmemory-demo-key`, which belongs to the user `demo_user`. The API logs a
warning while it is enabled. It is only for trying the API on your own machine.

### Use your own keys

The server never stores keys, only `userId:sha256(key)` entries in
`API_KEY_OWNERS`. Setting `API_KEY_OWNERS` replaces the demo key.

```bash
export CALLMEMORY_KEY="$(openssl rand -hex 32)"
echo "API_KEY_OWNERS=user_42:$(printf %s "$CALLMEMORY_KEY" | openssl dgst -sha256 -r | cut -d' ' -f1)"
```

Put the printed line in `.env` (replacing any existing `API_KEY_OWNERS` line),
then run `docker compose up -d`. Compose reads `.env` automatically.

Separate several users with commas. To revoke a key, remove its entry and
restart the API container. Use HTTPS when exposing the API beyond localhost.

## Try it

Save two memories:

```bash
curl -H "X-API-Key: $CALLMEMORY_KEY" -X POST http://localhost:3000/memories \
  -H "Content-Type: application/json" \
  -d '{"text":"Prefers to be called after 6pm on weekdays","tags":["schedule","calls"]}'
```

```bash
curl -H "X-API-Key: $CALLMEMORY_KEY" -X POST http://localhost:3000/memories \
  -H "Content-Type: application/json" \
  -d '{"text":"Is allergic to peanuts","tags":["health"]}'
```

List the user's memories:

```bash
curl -H "X-API-Key: $CALLMEMORY_KEY" "http://localhost:3000/memories"
```

Search them. Run this twice: the `X-Cache` header changes from `MISS` to `HIT`.

```bash
curl -i -H "X-API-Key: $CALLMEMORY_KEY" "http://localhost:3000/memories/search?q=calls"
```

See a validation error:

```bash
curl -H "X-API-Key: $CALLMEMORY_KEY" -X POST http://localhost:3000/memories \
  -H "Content-Type: application/json" \
  -d '{"text":"","tags":"not-a-list"}'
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

Semantic mode averages pretrained English word embeddings and ranks memories by cosine similarity (minimum 0.45). Each memory's vector (from its text and tags) is computed once when it is saved and stored with it, so a search only embeds the query. Memories saved before vectors were stored get theirs on the first semantic search. The word vectors load when the server starts, which adds a few seconds to startup. Word order and negation can change a fact's meaning even if the vectors are similar, so read the returned text.

Forget a memory (use an `id` from any response above). A second delete of the
same id returns `404`, and the memory no longer appears in search results:

```bash
curl -i -H "X-API-Key: $CALLMEMORY_KEY" -X DELETE http://localhost:3000/memories/<id>
```

Check health:

```bash
curl http://localhost:3000/health
```

## Run it without Docker for the API

```bash
cp .env.example .env
docker compose up -d mongo redis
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
  part of their cache keys. Saving or deleting a memory increases the version, so the
  user's old cached searches are never read again.
- **Stored embeddings:** each memory keeps its 100-dimension word vector in
  MongoDB (hidden from API responses). With 2,000 memories for one user, an
  uncached semantic search took about 30 ms with stored vectors and 120–175 ms
  when every memory had to be embedded on each query.
- **Redis is optional at runtime.** If Redis is down, the API still starts and
  searches go straight to MongoDB. `/health` reports `"degraded"`.

## Next steps

- **Vector index:** semantic search still compares the query with every one of
  the user's memories. With many memories per user, a vector index (for example
  MongoDB Atlas Vector Search) would find the nearest ones without a full scan.
- **Better extraction:** transcript import keeps first-person English statements
  using fixed rules. An LLM would catch facts said in other ways.
