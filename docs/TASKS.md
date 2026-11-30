# Tasks

One line per task. Claim before coding: `[agent] In progress — what, branch, files`.
When finished, change it to `Done — outcome, branch, next step`.

## Claimed and done
- [codex] Done — API-key ownership, English transcript import and local embedding search on `codex/api-key-auth`. All 18 integration tests passed. Verified transcript import and semantic recall through the running Compose API. Next: Shivang reviews and merges.
- [claude] In progress — v2 fixes on top of `codex/api-key-auth`: make `docker compose up` work with a public demo key, and stop accepting `userId` from requests (the API key alone decides the user). Branch `claude/v2-fixes`. Files: `docker-compose.yml`, `.env.example`, `src/config/index.js`, `src/middleware/auth.js`, `src/middleware/validate.js`, `tests/`, `README.md`, `AGENTS.md`, `docs/TASKS.md`.
- [claude] Done — v1: project setup, `POST /memories`, `GET /memories`, `GET /memories/search` with Redis cache, central error handler, `/health`, Dockerfile and Compose, README, 13 tests. Merged into `main` on 30 Nov 2026. Next: pick a next-version task below.
- [claude] Done — added `AGENTS.md`, `CLAUDE.md` and this file so every agent gets the same context. Merged into `main` on 30 Nov 2026.
