# DevPilot AI — n8n Cloud Workflows

Import the JSON files in `workflows/` into your **n8n Cloud** workspace.

## Required n8n Cloud Variables / Credentials
1. Set n8n workflow timezone to `Asia/Kolkata` (Settings -> Timezone).
2. Configure environment variable or header in each HTTP Request node:
   - `BACKEND_BASE_URL` (e.g., your deployed backend HTTPS URL)
   - `X-Internal-Secret`: must match `INTERNAL_API_SECRET` in `.env`
   - `X-Idempotency-Key`: prevents duplicate runs on retries

## Schedules
| Workflow | Schedule (IST) | Endpoint |
|---|---|---|
| `01-devintel-ingest.json` | Every 4 hours | `POST /api/internal/jobs/devintel` |
| `02-opportunities-radar.json` | Every 6 hours | `POST /api/internal/jobs/opportunities` |
| `03-performance-rollup.json` | Daily 23:30 IST (Sunday also runs weekly analysis) | `POST /api/internal/jobs/performance_rollup` |
| `04-brief-morning-0900-ist.json` | Daily 09:00 IST | `POST /api/internal/jobs/morning_report` |
| `05-brief-evening-2100-ist.json` | Daily 21:00 IST | `POST /api/internal/jobs/evening_report` |

Note: The backend also runs an internal `node-cron` fallback scheduler in `Asia/Kolkata` using the same idempotency keys in `automation_runs`, so the system remains autonomous even if n8n Cloud is paused.
