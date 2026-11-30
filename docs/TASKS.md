# Tasks

One line per task. Claim before coding: `[agent] In progress — what, branch, files`.
When finished, change it to `Done — outcome, branch, next step`.

## Claimed and done
- [codex] In progress — API-key authentication and per-user access for memory routes, branch `codex/api-key-auth`. Files: src/config/index.js, src/middleware/auth.js, src/middleware/validate.js, src/routes/memory.routes.js, tests/setup-env.js, tests/memories.test.js, .env.example, docker-compose.yml, README.md, AGENTS.md, docs/TASKS.md.

- [claude] Done — v1: project setup, `POST /memories`, `GET /memories`, `GET /memories/search` with Redis cache, central error handler, `/health`, Dockerfile and Compose, README, 13 tests. Merged into `main` on 30 Nov 2026. Next: pick a next-version task below.
- [claude] Done — added `AGENTS.md`, `CLAUDE.md` and this file so every agent gets the same context. Merged into `main` on 30 Nov 2026.

## Next version (not claimed)

- Pulling facts out of a raw call transcript automatically (today the caller sends the facts).
- Semantic (meaning-based) search with embeddings, so "food allergies" finds "allergic to peanuts".
