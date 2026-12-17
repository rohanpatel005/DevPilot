# DevPilot AI

**Autonomous Developer Intelligence, Career Opportunity & Performance Management System**

DevPilot AI is a proactive, background-first autonomous AI agent system designed for engineers targeting **Forward Deployed Engineer (FDE)** and **AI Engineering** roles.

## Architecture
- **Backend**: Node.js + Express + TypeScript modular monolith (`backend/src/modules/*`)
  - `profile`: Configurable career objective, skills, learning goals, weekday/weekend hours.
  - `devintel`: GitHub Trending, monitored repo releases, Hugging Face Daily Papers, arXiv, Hacker News + Gemini structured scoring.
  - `opportunities`: Remotive, Arbeitnow, HN Hiring + company intelligence + 35/25/20/10/10 weighted scoring + live skill-gap analysis.
  - `performance`: Evidence-only activity tracking (GitHub commits/PRs, completed tasks), daily IST rollups, Sunday weekly reports.
  - `intelligence`: Cross-module recommendation synthesis + 9:00 AM & 9:00 PM IST report generation.
  - `notifications`: Email (SMTP / Gmail API) + WhatsApp (Meta Business Cloud API / Twilio) with deduplication, rate limits, and retries.
- **Database**: PostgreSQL with 18 normalized tables (`backend/src/lib/db/migrations/001_init_core.sql`).
- **Scheduler**: Dual-layer autonomy — **n8n Cloud** workflows (`n8n/workflows/*.json`) + internal `node-cron` fallback (`Asia/Kolkata`) backed by `automation_runs` idempotency locking.
- **Frontend**: React + Vite + TypeScript + Tailwind CSS + Recharts 10-page dark-mode intelligence dashboard.

## Quick Start

### 1. Configure Environment
```bash
cp .env.example .env
```
Fill in:
- `DATABASE_URL` (e.g., `postgresql://postgres:<password>@localhost:5432/devpilot` or use `docker compose up -d postgres`)
- `GEMINI_API_KEY` (Google Gemini API key)
- `GITHUB_TOKEN` & `GITHUB_USERNAME` (optional, increases rate limits & tracks your commits)
- `ALERT_RECIPIENT_EMAIL` + SMTP or Gmail OAuth2 credentials
- `ALERT_RECIPIENT_WHATSAPP` + Meta WhatsApp Cloud API or Twilio credentials

### 2. Run Database Migrations & Seed Initial Profile
```bash
npm run migrate
npm run seed
```

### 3. Start Backend & Frontend
```bash
npm run dev:backend
npm run dev:frontend
```
Or deploy the full stack with Docker:
```bash
docker compose up --build -d
```

## Verification
```bash
npm run typecheck
npm test
npm run build
```
