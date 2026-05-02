# SnoreSense — Sleep Health Monitor

ESP32 + AI-powered snoring detection with a full-stack web dashboard.

---

## Quick Start

### 1 — Backend

```bash
cd backend
cp .env.example .env          # fill in DATABASE_URL + JWT_SECRET
npm install
npm run db:generate           # generates Prisma client
npm run db:push               # pushes schema to PostgreSQL
node prisma/seed.js           # creates demo users + 7 days of data
npm run dev                   # starts on http://localhost:3001
```

### 2 — Frontend

```bash
cd frontend
npm install
npm run dev                   # starts on http://localhost:5173
```

Open **http://localhost:5173** — graphs load with mock data immediately (no backend required).

Demo credentials (after seeding):

| Role    | Email                     | Password    |
|---------|---------------------------|-------------|
| Patient | ahmad@snoresense.com      | patient123  |
| Doctor  | sara@snoresense.com       | doctor123   |

---

## Project Structure

```
snoresense/
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma          ← Database schema
│   │   └── seed.js                ← Demo data seed
│   └── src/
│       ├── middleware/auth.js     ← JWT guard + role check
│       ├── routes/
│       │   ├── auth.js            ← Login / Register / Me
│       │   ├── snoreLogs.js       ← Snore event CRUD + aggregates
│       │   └── sessions.js        ← Sleep session management
│       └── server.js
└── frontend/
    └── src/
        ├── api/client.js          ← Axios instance + interceptors
        ├── context/AuthContext.jsx← Auth state (login / logout)
        ├── data/mockData.js       ← Mock data (graphs work offline)
        ├── components/
        │   ├── HourlyLineChart.jsx ← Recharts AreaChart
        │   ├── WeeklyBarChart.jsx  ← Recharts BarChart (risk-coloured)
        │   ├── HistoryTable.jsx    ← Expandable sleep log table
        │   ├── RiskBadge.jsx       ← Normal / Warning / High Risk pill
        │   ├── Sidebar.jsx         ← Nav sidebar
        │   └── SummaryCard.jsx     ← KPI card
        └── pages/
            ├── Login.jsx           ← Split-panel login page
            └── Dashboard.jsx       ← Main dashboard layout
```

---

## REST API Reference

### Auth

| Method | Endpoint              | Auth | Description              |
|--------|-----------------------|------|--------------------------|
| POST   | /api/auth/register    | —    | Create account           |
| POST   | /api/auth/login       | —    | Returns JWT token        |
| GET    | /api/auth/me          | JWT  | Current user info        |

### Snore Logs

| Method | Endpoint                       | Auth          | Description                              |
|--------|--------------------------------|---------------|------------------------------------------|
| POST   | /api/snore-logs                | deviceId body | **ESP32/AI** posts a snore event         |
| GET    | /api/snore-logs/tonight        | JWT           | Tonight's events + aggregate             |
| GET    | /api/snore-logs/weekly         | JWT           | 7-day daily aggregates (for bar chart)   |
| GET    | /api/snore-logs                | JWT           | Paginated history (`?page=1&limit=20`)   |
| GET    | /api/snore-logs/:id            | JWT           | Single event                             |
| GET    | /api/snore-logs/user/:userId   | DOCTOR/ADMIN  | View another patient's logs              |

### Sleep Sessions

| Method | Endpoint                | Auth      | Description                    |
|--------|-------------------------|-----------|--------------------------------|
| POST   | /api/sessions/start     | deviceId  | ESP32 signals sleep start      |
| PUT    | /api/sessions/:id/end   | JWT       | Close session, compute totals  |
| GET    | /api/sessions           | JWT       | Paginated session list         |
| GET    | /api/sessions/:id       | JWT       | Session + all snore events     |

### Hardware Payload Example (ESP32 → POST /api/snore-logs)

```json
{
  "deviceId":        "ESP32-DEVICE-001",
  "recordedAt":      "2026-05-02T02:14:30.000Z",
  "durationSeconds": 90,
  "riskLevel":       "WARNING",
  "confidenceScore": 0.92,
  "aiAnalysis":      "Moderate snoring episode detected.",
  "sessionId":       7
}
```

---

## Database Schema (summary)

```
User          — id, email, name, passwordHash, role (PATIENT|DOCTOR|ADMIN), deviceId
SleepSession  — id, userId, startTime, endTime, totalMinutes, totalSnoreMin, overallRisk
SnoreLog      — id, userId, sessionId, recordedAt, durationSeconds, riskLevel,
                confidenceScore, aiAnalysis, audioFileUrl
AuthToken     — id, userId, token, expiresAt, revoked
```

Risk levels: `NORMAL` · `WARNING` · `HIGH_RISK`
