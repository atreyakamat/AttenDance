# AttenDance — Institutional-Grade Attendance System

A production-ready college attendance system that eliminates proxy attendance through time-bound sessions, one-time tokens, and multi-factor confidence scoring.

## Features

- **90-second Time-bound Sessions** — Teachers start attendance windows that auto-expire
- **Confidence Scoring** — Every attendance mark receives a trust score (timing + session factors)
- **Immutable Audit Ledger** — SHA-256 hash-chained records for tamper detection
- **Attendance Corrections** — Governed correction workflow with approval chain
- **One-time Tokens** — Secure, non-reusable tokens bound to session, student, and IP
- **Role-based Access** — Student, Teacher, and Admin dashboards
- **JWT Authentication** — Access + refresh token flow with secure cookie storage
- **Demo Mode** — Safe, isolated demo environment for evaluation
- **Docker Ready** — Single-command deployment with Docker Compose

## Prerequisites

- Node.js 18+
- PostgreSQL 15+
- Docker & Docker Compose (for containerised deployment)

---

## Quick Start (Development)

### 1. Database Setup

```sql
CREATE DATABASE attendance;
```

### 2. Backend

```bash
cd server
cp ../.env.example .env    # edit with your local values
npm install
npm run migrate:all        # runs all migration phases
npm run seed               # seed demo data
npm run dev                # starts on :3000
```

### 3. Frontend

```bash
cd client
npm install
npm run dev                # starts on :5173
```

### 4. Open

Navigate to **http://localhost:5173**

---

## Production Deployment (Docker)

### 1. Configure Environment

```bash
cp .env.example .env
# Edit .env — set strong JWT_SECRET, JWT_REFRESH_SECRET, DB_PASSWORD
```

### 2. Build & Start

```bash
docker compose up -d --build
```

This starts three containers:

| Service  | Port | Description                |
|----------|------|----------------------------|
| db       | 5432 | PostgreSQL 16              |
| server   | 3000 | Node.js API                |
| client   | 80   | Nginx (static + API proxy) |

### 3. Run Migrations & Seed

```bash
docker compose exec server node src/db/migrate-all.js
docker compose exec server node src/db/seed.js
```

### 4. Verify

```bash
curl http://localhost/api/health
# → { "status": "ok", "database": "connected", ... }
```

### 5. Stop

```bash
docker compose down          # keeps data
docker compose down -v       # removes data volume
```

---

## Test Accounts

Password for all accounts: `password123`

| Role    | Email                     | Name              |
|---------|---------------------------|-------------------|
| Admin   | admin@college.edu         | Administrator     |
| Teacher | prof.sharma@college.edu   | Dr. Anita Sharma  |
| Teacher | prof.kumar@college.edu    | Prof. Rajesh Kumar|
| Student | student1@college.edu      | Aakash Singh      |
| Student | student6@college.edu      | Anjali Nair       |

---

## API Endpoints

### Authentication
- `POST /api/auth/login` — Login
- `POST /api/auth/logout` — Logout
- `POST /api/auth/refresh` — Refresh token
- `GET  /api/auth/me` — Current user

### Student
- `GET  /api/student/dashboard` — Dashboard with subjects and attendance
- `POST /api/student/request-token` — Request one-time attendance token
- `POST /api/student/mark-attendance` — Mark attendance with token

### Teacher
- `GET  /api/teacher/today-classes` — Today's schedule
- `POST /api/teacher/start-session` — Start 90-second session
- `GET  /api/teacher/session-status/:id` — Check session status

### Admin
- `GET  /api/admin/dashboard` — System statistics & governance overview
- `GET  /api/admin/classrooms` — List classrooms
- `GET  /api/admin/attendance-logs` — View attendance records
- `POST /api/admin/sync` — Sync attendance data

### Corrections
- `POST /api/corrections` — Submit a correction request
- `GET  /api/corrections` — List corrections (with role-based filtering)
- `PUT  /api/corrections/:id/review` — Approve / reject a correction

### Demo
- `GET  /api/demo/status` — Demo mode status
- `GET  /api/demo/workflow` — Guided workflow steps
- `GET  /api/demo/audit-log` — Demo audit log

### Health
- `GET  /api/health` — Health check with DB connectivity

---

## Architecture

```
├── docker-compose.yml            # Container orchestration
├── .env.example                  # Environment variable reference
│
server/
├── Dockerfile                    # Multi-stage production build
├── src/
│   ├── config/
│   │   ├── database.js          # PostgreSQL pool (config-driven)
│   │   └── environment.js       # Centralised env config with validation
│   ├── controllers/             # Route handlers
│   ├── db/
│   │   ├── migrate.js           # Phase 1 — core tables
│   │   ├── migrate-phase2.js    # Phase 2 — extended tables
│   │   ├── migrate-phase3.js    # Phase 3 — governance tables
│   │   ├── migrate-all.js       # Run all phases sequentially
│   │   └── seed.js              # Demo data seeder
│   ├── middleware/               # Auth, role guards
│   ├── routes/                   # Express route definitions
│   ├── services/                 # Business logic (sessions, tokens, confidence, audit, ledger)
│   └── utils/ip.js              # IP extraction utility
│
client/
├── Dockerfile                    # Multi-stage Vite build → Nginx
├── nginx.conf                    # Reverse proxy + SPA routing
├── capacitor.config.json         # Capacitor mobile config
├── android/                      # Native Android project (Capacitor)
│   ├── app/                     # Android app module
│   ├── gradle/                  # Gradle wrapper
│   └── build.gradle             # Android build config
├── src/
│   ├── contexts/AuthContext.jsx  # Auth state provider
│   ├── pages/                    # Role-based dashboards
│   ├── components/               # Shared UI (demo controls, landing sections)
│   └── services/api.js           # Axios client with platform-aware base URL
```

## Security Features

1. **Helmet** — Security HTTP headers (XSS, clickjacking, MIME sniffing protection)
2. **Rate Limiting** — 30 auth attempts / 15 min, 120 API requests / min
3. **Compression** — Gzip response compression
4. **Token Binding** — One-time tokens bound to session, student, and IP
5. **Immediate Invalidation** — Tokens marked used upon consumption
6. **Immutable Ledger** — SHA-256 hash chain prevents record tampering
7. **Audit Logging** — Structured audit trail for governance
8. **Graceful Shutdown** — SIGTERM / SIGINT handling with DB pool cleanup
9. **Config Validation** — Production startup blocks on missing secrets

---

## Mobile App (Android)

The web app is wrapped as a native Android app using [Capacitor](https://capacitorjs.com/).

### Prerequisites

- **Android Studio** (latest stable) with SDK Platform 34+
- **Android SDK Build-Tools** 34+
- **Java 17+** (bundled with Android Studio)
- Set `ANDROID_HOME` environment variable to your SDK path

### Quick Build

```bash
# From project root
npm run mobile:sync       # builds web + syncs to Android project
npm run mobile:open       # opens in Android Studio

# Or build the APK directly
npm run mobile:build      # builds debug APK
```

### Step-by-step

```bash
cd client

# 1. Build the web assets
npm run build

# 2. Sync web assets into the native project
npx cap sync android

# 3. Option A — Open in Android Studio (recommended)
npx cap open android
# Then: Build → Build Bundle(s) / APK(s) → Build APK(s)

# 4. Option B — CLI build (requires ANDROID_HOME set)
cd android
./gradlew assembleDebug           # Linux / macOS
gradlew.bat assembleDebug         # Windows

# APK output:
# android/app/build/outputs/apk/debug/app-debug.apk
```

### Configure API Server URL

When running the mobile app, the Vite proxy is not available. The app needs to connect to your backend server directly. Edit the server URL in `client/src/services/api.js`:

```js
// Set window.__ATTENDANCE_API__ before the app loads,
// or modify the fallback URL in resolveBaseURL():
const host = window.__ATTENDANCE_API__ || 'https://your-server.example.com';
```

For development, you can also use live-reload:

```bash
npx cap run android --livereload --external
```

### Release Build (Signed APK)

```bash
cd client/android

# Generate a keystore (one-time)
keytool -genkey -v -keystore attendance.keystore \
  -alias attendance -keyalg RSA -keysize 2048 -validity 10000

# Build signed release APK
./gradlew assembleRelease
# APK: android/app/build/outputs/apk/release/app-release.apk
```

---

## Testing

```bash
cd server

# Unit tests (confidence scoring)
npm run test:unit

# Integration tests
npm run test:integration

# All tests
npm run test:all
```

---

## Environment Variables

See [.env.example](.env.example) for the full list of configurable environment variables with descriptions.

## License

MIT
