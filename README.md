# CodeSync AI — Real-Time Collaborative Coding & Technical Interview Platform

> **One shared room for coding together, talking through ideas, and running technical interviews — with an AI assistant built right in.**

CodeSync AI combines a multiplayer code editor, collaborative whiteboard, peer-to-peer audio/video, sandboxed code execution, an AI coding copilot, session replay, and AI-generated interview scorecards in a single workspace.

---

## Current Status

**Working MVP prototype** (see [TODO.md](TODO.md) for the full changelog and roadmap).

- **Works out of the box locally** using an in-memory H2 database (no Docker required to explore the UI).
- **Real Docker execution & live AI** require Docker Desktop and an `OPENAI_API_KEY` — otherwise both gracefully fall back to clearly defined demo/simulation modes.
- **Known upcoming integrations**:
  - Wiring a visible **End Interview** button in the room header for the scorecard modal.
  - Supporting arbitrary Java class names (currently Docker expects `Main.java` / `java Main`).
  - Fixing the `####` heading order bug in the AI Copilot Markdown renderer.
  - Switching local dev to PostgreSQL + Redis so data persists across backend restarts.
  - Upgrading code sync from last-write-wins to CRDT/OT (e.g., Yjs) and adding TURN servers for WebRTC across strict NATs.

---

## Key Features

* **Multiplayer Code Workspace**: Real-time Monaco Editor sync with version tracking and live remote cursor overlays over WebSocket (STOMP + SockJS).
* **Private Rooms with Passcodes**: Optional BCrypt-hashed room passcodes enforced on join (HTTP `403`), both from the Dashboard Join modal and when opening `/room/:roomCode` directly.
* **Integrated Chat & Audio/Video**: Live room chat (`Chat Workspace`) with disconnect cleanup, plus P2P WebRTC voice/video signaling over STOMP (Google STUN servers).
* **Persistent Collaborative Whiteboard**: Freehand, rectangle, circle, line, and eraser tools synced in real time and saved to the database.
* **Sandboxed Code Execution**: Executes Python, JavaScript, Java, and C++ in isolated Docker containers (`--network none`, 128 MB RAM, 0.5 CPU, 5s timeout) with automatic simulation fallback when Docker isn't running. Records every run in `ExecutionHistory`.
* **AI Coding Copilot**: Side panel with `Code Review`, `Big-O Math`, `Optimize Code`, `Suggest Hint`, and free-text `CHAT` queries, plus syntax-highlighted code cards with **Copy** and **Inject to Editor** buttons. Defaults to `gpt-4o-mini` (configurable via `OPENAI_MODEL`) or demo mode when no API key is set.
* **Interview Scorecards**: Backend evaluation workflow generating a structured Markdown scorecard and parsed numeric rating (1–10) from final code and chat transcript.
* **Session Playback (Code + Whiteboard)**: Timeline scrubber with play/pause/reset/speed controls and **Code / Split / Board** views replaying recorded `CODE_EDIT`, `DRAW`, and `CLEAR` events.
* **Live Analytics Dashboard**: Real streak, total executions, rooms joined, hours logged (capped at 12h per session), 7-day activity chart, language breakdown, and a **Rooms / Executions** history switcher.

---

## Tech Stack

* **Backend**: Java 21, Spring Boot 3.2.4, Spring Security, JWT (`jjwt`), WebSockets (STOMP + SockJS), Spring Data JPA, H2 (`dev`), PostgreSQL & Redis (`prod`).
* **Frontend**: React 18, TypeScript, Vite 5, Tailwind CSS, Monaco Editor (`@monaco-editor/react`), Zustand, Axios, Recharts, Framer Motion, `@stomp/stompjs`.
* **DevOps**: Docker, Docker Compose, Nginx reverse proxy.

---

## Project Structure

```text
codesync-ai/
├── backend/                  # Spring Boot API & WebSocket server (includes Dockerfile)
├── frontend/                 # React SPA (includes Dockerfile & nginx.conf)
├── docker-compose.yml        # PostgreSQL, Redis, backend, and frontend stack
├── .env.example              # Environment variable template
├── TODO.md                   # Handoff notes, completed work & roadmap
└── README.md
```

---

## Quick Start

### Prerequisites
* **Java 21+** & **Maven**
* **Node.js 20+**
* **Docker Desktop** *(optional for `dev` mode; required for real sandbox execution and PostgreSQL/Redis)*

### Option A: Local Development (Fastest — H2 in-memory DB)

1. **Start the backend** (port `8080`):
   ```bash
   cd backend
   mvn spring-boot:run
   ```
2. **Start the frontend** (port `5173`):
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
3. Open `http://localhost:5173`, register an account, and create or join a room.

> **Note:** In `dev` mode, data lives in H2 memory and resets when the backend restarts. Use Option B (or `SPRING_PROFILES_ACTIVE=prod`) for persistent PostgreSQL storage.

### Option B: Full Stack with Docker Compose (PostgreSQL + Redis)

1. **Configure environment variables**:
   ```bash
   cp .env.example .env
   ```
   Update `JWT_SECRET`, `POSTGRES_PASSWORD`, and (optionally) `OPENAI_API_KEY` in `.env`.
2. **Build and run all services**:
   ```bash
   docker compose up --build
   ```
3. Open `http://localhost:3000` (Nginx serves the frontend and proxies `/api/` and `/ws-collab/` to the backend).

---

## Environment Variables

Copy `.env.example` to `.env`:

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `JWT_SECRET` | dev fallback in properties | Secret key used to sign JWTs |
| `JWT_EXPIRATION_MS` | `86400000` (24h) | JWT token lifetime |
| `OPENAI_API_KEY` | `mock-key` | OpenAI key (`mock-key` or blank enables demo mode) |
| `OPENAI_API_URL` | `https://api.openai.com/v1/chat/completions` | Chat completions endpoint |
| `OPENAI_MODEL` | `gpt-4o-mini` | Model sent to OpenAI |
| `CORS_ALLOWED_ORIGINS` | `*` (dev) / `localhost:3000,5173` (Compose) | Comma-separated allowed origins |
| `POSTGRES_PASSWORD` | `password123` | PostgreSQL password (Compose / `prod`) |
| `VITE_API_URL` | `http://localhost:8080/api/v1` | Frontend API base URL |
| `VITE_WS_URL` | derived from `VITE_API_URL` | Optional explicit WebSocket URL |

---

## Verification & Testing

```bash
# Backend unit tests (JUnit 5 + Mockito)
mvn -f backend/pom.xml test

# Frontend TypeScript check & production build
cd frontend && npx tsc --noEmit && npm run build
```

---

## REST API & WebSocket Reference

### Auth
* `POST /api/v1/auth/register` — Create user account
* `POST /api/v1/auth/login` — Authenticate and receive Bearer JWT
* `GET /api/v1/auth/me` — Fetch current user profile

### Rooms & Collaboration
* `POST /api/v1/rooms` — Create a public or private room (`isPrivate`, optional `password`)
* `GET /api/v1/rooms/{roomCode}` — Join/read room state (send `X-Room-Password` header for private rooms)
* `GET /api/v1/rooms/history` — List rooms the user has participated in
* `GET /api/v1/rooms/{roomCode}/chat` — Fetch room chat transcript
* `GET /api/v1/rooms/{roomCode}/participants` — Fetch active room participants
* `GET /api/v1/rooms/{roomCode}/whiteboard` — Fetch saved whiteboard elements
* `GET /api/v1/rooms/{roomCode}/playback` — Fetch recorded `CODE_EDIT`, `DRAW`, and `CLEAR` events

### Execution, AI & Interviews
* `POST /api/v1/rooms/{roomId}/execute` — Run code (Docker sandbox or simulation fallback)
* `POST /api/v1/rooms/{roomId}/ai-query` — Query Copilot (`CODE_REVIEW`, `COMPLEXITY`, `HINT`, `OPTIMIZATION`, `CHAT`)
* `POST /api/v1/interviews/{roomCode}/complete` — Generate and store AI interview scorecard
* `GET /api/v1/interviews/{roomCode}/scorecard` — Retrieve completed interview scorecard

### Analytics
* `GET /api/v1/analytics/me` — User streak, executions, sessions, time logged, weekly activity, and language breakdown
* `GET /api/v1/analytics/me/executions` — Recent code execution history (latest 25 runs)

### WebSocket Channels (STOMP over `/ws-collab`)
* **Send prefix**: `/app`
  * `/app/room/{roomCode}/code-update`
  * `/app/room/{roomCode}/cursor-update`
  * `/app/room/{roomCode}/chat-send`
  * `/app/room/{roomCode}/whiteboard-draw`
  * `/app/room/{roomCode}/webrtc-signal`
* **Subscribe topics**:
  * `/topic/room/{roomCode}/code`
  * `/topic/room/{roomCode}/cursors`
  * `/topic/room/{roomCode}/chat`
  * `/topic/room/{roomCode}/whiteboard`
  * `/topic/room/{roomCode}/webrtc`
