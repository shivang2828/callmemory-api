# Tasks

One line per task. Claim before coding: `[agent] In progress — what, branch, files`.
When finished, change it to `Done — outcome, branch, next step`.

## Claimed and done

- [codex] Done — API-key ownership, English transcript import and local embedding search on `codex/api-key-auth`. All 18 integration tests passed. Verified transcript import and semantic recall through the running Compose API. Merged into `main` on 30 Nov 2026.
- [claude] Done — v2 fixes on top of `codex/api-key-auth`: `docker compose up` now works with no setup using a public demo key (`callmemory-demo-key`, warning logged, replaced by setting `API_KEY_OWNERS`), and any `userId` in a request is ignored because the API key alone decides the user. 18 tests pass; README steps checked in Docker. Branch `claude/v2-fixes`. Merged into `main` on 30 Nov 2026.
- [claude] Done — v1: project setup, `POST /memories`, `GET /memories`, `GET /memories/search` with Redis cache, central error handler, `/health`, Dockerfile and Compose, README, 13 tests. Merged into `main` on 30 Nov 2026.
- [claude] Done — added `AGENTS.md`, `CLAUDE.md` and this file so every agent gets the same context. Merged into `main` on 30 Nov 2026.

## v3

- [claude] In progress — `DELETE /memories/:id`, and store each memory's embedding when it is saved (backfilling older memories on first semantic search). Branch `claude/v3-delete-embeddings`. Files: `src/models/memory.model.js`, `src/services/memory.service.js`, `src/services/semantic.service.js`, `src/controllers/memory.controller.js`, `src/routes/memory.routes.js`, `src/middleware/validate.js`, `tests/memories.test.js`, `README.md`, `AGENTS.md`, `docs/TASKS.md`.
