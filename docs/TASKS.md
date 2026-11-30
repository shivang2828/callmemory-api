# Tasks

One line per task. Claim before coding: `[agent] In progress — what, branch, files`.
When finished, change it to `Done — outcome, branch, next step`.

## Claimed and done

- [codex] Done — API-key ownership, English transcript import and local embedding search on `codex/api-key-auth`. All 18 integration tests passed. Verified transcript import and semantic recall through the running Compose API. Merged into `main` on 30 Nov 2026.
- [claude] Done — v2 fixes on top of `codex/api-key-auth`: `docker compose up` now works with no setup using a public demo key (`callmemory-demo-key`, warning logged, replaced by setting `API_KEY_OWNERS`), and any `userId` in a request is ignored because the API key alone decides the user. 18 tests pass; README steps checked in Docker. Branch `claude/v2-fixes`. Merged into `main` on 30 Nov 2026.
- [claude] Done — v1: project setup, `POST /memories`, `GET /memories`, `GET /memories/search` with Redis cache, central error handler, `/health`, Dockerfile and Compose, README, 13 tests. Merged into `main` on 30 Nov 2026.
- [claude] Done — added `AGENTS.md`, `CLAUDE.md` and this file so every agent gets the same context. Merged into `main` on 30 Nov 2026.

## Ideas for v3 (not claimed)

- `DELETE /memories/:id`, so a user can ask the assistant to forget something.
- Store each memory's embedding when it is saved, so semantic search does not re-compute every memory on each query.
