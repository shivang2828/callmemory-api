# Tasks

One line per task. Claim before coding: `[agent] In progress — what, branch, files`.
When finished, change it to `Done — outcome, branch, next step`.

## Claimed and done

- [claude] Done — v1: project setup, `POST /memories`, `GET /memories`, `GET /memories/search` with Redis cache, central error handler, `/health`, Dockerfile and Compose, README, 13 tests. Merged into `main` on 30 Nov 2026. Next: pick a next-version task below.
- [claude] Done — added `AGENTS.md`, `CLAUDE.md` and this file so every agent gets the same context. Merged into `main` on 30 Nov 2026.

## Next version (not claimed)

- Authentication, so a caller can only read their own memories.
- Pulling facts out of a raw call transcript automatically (today the caller sends the facts).
- Semantic (meaning-based) search with embeddings, so "food allergies" finds "allergic to peanuts".
