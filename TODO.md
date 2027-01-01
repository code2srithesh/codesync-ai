# CodeSync AI — Project Status & TODO

> **Motto:** *One shared room for coding together, talking through ideas, and running technical interviews — with an AI assistant built right in.*

This file serves as a handoff summary so work can continue seamlessly across sessions.

---

## Completed — Phase 1 (Uncommitted Local Changes)

Compilation verified via `mvn -f backend/pom.xml -q test-compile` and `./frontend/node_modules/.bin/tsc -p frontend/tsconfig.json --noEmit` (both exit 0).

### Modified Files
- `backend/src/main/java/com/codesync/service/OpenAIService.java` — Added `CHAT` handling (real OpenAI prompt + demo fallback) and `extractScore(scorecard)` to parse numeric ratings out of 10.
- `backend/src/main/java/com/codesync/controller/InterviewController.java` — Replaced hardcoded `evaluationScore = 8` with `aiService.extractScore(scorecard)`.
- `backend/src/main/java/com/codesync/service/SandboxExecutorService.java` — Persists `ExecutionHistory` on each run, increments `totalProblemsSolved` on `SUCCESS`, and stopped incrementing `totalSessionsJoined` on code execution.
- `backend/src/main/java/com/codesync/service/CollabService.java` — Hashes private room passcodes with `PasswordEncoder`, enforces passcode verification on join (`SecurityException`), increments `totalSessionsJoined` on room create/join, and records whiteboard `DRAW` events into `SessionPlayback`.
- `backend/src/main/java/com/codesync/controller/RoomController.java` — Accepts room passcode via `X-Room-Password` header (or `password` query param) and returns HTTP `403` on invalid passcode.
- `backend/src/main/java/com/codesync/dto/RoomRequest.java` — Added `@JsonProperty("isPrivate")` so Jackson binds the private room flag correctly.
- `backend/src/main/java/com/codesync/controller/WSCollabController.java` — Passes `username` when saving whiteboard elements so playback events attribute the drawer.
- `backend/src/main/resources/application.properties` — Reads `JWT_SECRET`, `JWT_EXPIRATION_MS`, `OPENAI_API_KEY`, and `OPENAI_API_URL` from environment variables (with local dev defaults).
- `docker-compose.yml` — Uses `${POSTGRES_PASSWORD:-password123}`, `${JWT_SECRET:-...}`, and `${OPENAI_API_KEY:-mock-key}`.
- `frontend/src/pages/Dashboard.tsx` — Wired stats and Recharts graphs to live `GET /api/v1/analytics/me`, added Private Room passcode inputs to Create/Join modals, and replaced silent mock creation/join fallbacks with real error messages.
- `frontend/src/components/Whiteboard.tsx` — Fixed self-echo check to compare `payload.sender` with `user?.username` instead of `stompClient.ws?.url`.
- `backend/src/test/java/com/codesync/service/CollabServiceTest.java` — Added 4 tests (private room hashing, wrong passcode rejection, valid passcode + session count, whiteboard playback event).
- `backend/src/test/java/com/codesync/service/SandboxExecutorServiceTest.java` — Added `ExecutionHistoryRepository` mock and updated counter assertions.

### New Files
- `backend/src/main/java/com/codesync/controller/AnalyticsController.java` — `GET /api/v1/analytics/me` and `GET /api/v1/analytics/me/executions`.
- `backend/src/test/java/com/codesync/service/OpenAIServiceTest.java` — 2 unit tests for `CHAT` fallback and `extractScore`.
- `.env.example` — Template for required/optional environment variables.
- `backend/Dockerfile` — Multi-stage Maven + Eclipse Temurin 21 build.
- `frontend/Dockerfile` — Multi-stage Node 20 + Nginx Alpine build.
- `frontend/nginx.conf` — SPA routing + reverse proxy for `/api/` and `/ws-collab/`.

---

## Manual Verification Needed (Run Locally)

- [ ] Run backend unit tests (17 total):
  ```bash
  mvn -f backend/pom.xml test
  ```
- [ ] Run frontend production build:
  ```bash
  cd frontend && npm run build
  ```
- [ ] Copy `.env.example` to `.env` and fill in `JWT_SECRET`, `POSTGRES_PASSWORD`, and optionally `OPENAI_API_KEY` (leave `mock-key` for demo mode).
- [ ] Test Docker Compose stack (requires Docker Desktop):
  ```bash
  docker compose up --build
  ```
- [ ] Smoke-test flows in browser: register/login, create/join private room (wrong vs right passcode), run code, ask AI Copilot a free-text question, complete interview scorecard, check Dashboard live metrics.
- [ ] Commit Phase 1 changes once verified.

---

## Phase 2 — Completed (Uncommitted Local Changes)

- [x] **Visual whiteboard replay**: `PlaybackRoom.tsx` now renders recorded `DRAW` and `CLEAR` events on a timeline-synced canvas with Code / Split / Board view modes; `CollabService.clearWhiteboardElements` and `WSCollabController` record `CLEAR` events with username.
- [x] **Remove remaining silent mock fallbacks**: `CodingRoom.tsx`, `PlaybackRoom.tsx`, and `Whiteboard.tsx` now show real error states (with retry/back actions) instead of silently falling back to fake data.
- [x] **Display recent execution history in UI**: `Dashboard.tsx` now includes a Rooms / Executions tab switcher wired to `GET /api/v1/analytics/me/executions`.
- [x] **Real `activeDaysStreak` & `totalTimeSpentSeconds` tracking**: `CollabService` updates session time on leave/disconnect (capped at 12h per session) and maintains consecutive-day streaks; `SandboxExecutorService` also updates streaks on code runs.
- [x] **Upgrade AI model & config**: `OpenAIService.java` now defaults to `gpt-4o-mini` via `OPENAI_MODEL` / `openai.model`; `SecurityConfig.java` reads comma-separated `CORS_ALLOWED_ORIGINS` / `app.cors.allowed-origins` and permits the `X-Room-Password` header; `CodingRoom.tsx` derives WebSocket URL from `VITE_WS_URL` / `VITE_API_URL`.
- [x] **Direct-URL room passcode UX**: `CodingRoom.tsx` prompts for the passcode on HTTP `403` and only activates WebSocket connections after room authorization succeeds.
- [ ] **Controller & WebSocket integration tests**: Expand beyond service unit tests to cover auth, private room access, analytics endpoints, and STOMP flows.

---

## Phase 3 — Production / Scale-Up

- [ ] **Conflict-free collaborative editing (CRDT/OT)**: Replace full-document last-write-wins sync with Yjs (or OT) for smooth simultaneous typing.
- [ ] **WebRTC reliability**: Add TURN server configuration (beyond public Google STUN) and multi-peer mesh/SFU support if more than 2 participants join.
- [ ] **Redis pub/sub scaling**: Wire Redis (`spring-boot-starter-data-redis` is already included) to broadcast WebSocket messages across multiple backend instances.
- [ ] **Rate limiting & sandbox hardening**: Add rate limits on AI/code-execution endpoints and consider isolated worker containers instead of mounting Docker directly in the backend.
- [ ] **Frontend tests & CI**: Add Vitest/Playwright tests and a GitHub Actions workflow for backend tests + frontend build.
