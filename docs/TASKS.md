# Tasks

One line per task. Claim before coding: `[agent] In progress — what, branch, files`.
When finished, change it to `Done — outcome, branch, next step`.

## Claimed and done

- [claude] Done — v1: project setup, `POST /memories`, `GET /memories`, `GET /memories/search` with Redis cache, central error handler, `/health`, Dockerfile and Compose, README, 13 tests. Branch `claude/first-version`. Next: Shivang reviews and merges into `main`.
- [claude] Done — added `AGENTS.md`, `CLAUDE.md` and this file so every agent gets the same context. Branch `claude/first-version`.

## Next version (not claimed)

- Authentication, so a caller can only read their own memories.
- Pulling facts out of a raw call transcript automatically (today the caller sends the facts).
- Semantic (meaning-based) search with embeddings, so "food allergies" finds "allergic to peanuts".
