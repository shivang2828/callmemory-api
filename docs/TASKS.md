# Tasks

One line per task. Claim before coding: `[agent] In progress — what, branch, files`.
When finished, change it to `Done — outcome, branch, next step`.

## Claimed and done

- [codex] Done — API-key ownership, English transcript import and local embedding search on `codex/api-key-auth`. All 18 integration tests passed. Verified transcript import and semantic recall through the running Compose API. Merged into `main` on 30 Nov 2026.
- [claude] Done — v2 fixes on top of `codex/api-key-auth`: `docker compose up` now works with no setup using a public demo key (`callmemory-demo-key`, warning logged, replaced by setting `API_KEY_OWNERS`), and any `userId` in a request is ignored because the API key alone decides the user. 18 tests pass; README steps checked in Docker. Branch `claude/v2-fixes`. Merged into `main` on 30 Nov 2026.
- [claude] Done — v1: project setup, `POST /memories`, `GET /memories`, `GET /memories/search` with Redis cache, central error handler, `/health`, Dockerfile and Compose, README, 13 tests. Merged into `main` on 30 Nov 2026.
- [claude] Done — added `AGENTS.md`, `CLAUDE.md` and this file so every agent gets the same context. Merged into `main` on 30 Nov 2026.

## v3

- [claude] Done — v3: `DELETE /memories/:id` (204, or 404 for missing or another user's memory; invalidates cached searches) and stored embeddings (saved on create and import, backfilled for older memories on first semantic search, model loaded at startup). About 4–6× faster uncached semantic search at 2,000 memories. 26 tests pass; checked in Docker. Branch `claude/v3-delete-embeddings`. Merged into `main` on 30 Nov 2026. Possible v4: vector index (Atlas Vector Search) instead of scanning, LLM-based extraction.
