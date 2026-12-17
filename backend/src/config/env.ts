import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Load from monorepo root .env first, then backend/.env if present
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  APP_BASE_URL: z.string().url().default('http://localhost:5173'),
  BACKEND_BASE_URL: z.string().url().default('http://localhost:4000'),
  TIMEZONE: z.string().default('Asia/Kolkata'),

  DATABASE_URL: z
    .string()
    .min(1)
    .default('postgresql://devpilot:devpilot_secret@localhost:5432/devpilot'),
  DB_POOL_MAX: z.coerce.number().int().positive().default(10),

  INTERNAL_API_SECRET: z.string().min(8).default('devpilot-local-internal-secret'),

  GEMINI_API_KEY: z.string().optional().default(''),
  GEMINI_PRIMARY_MODEL: z.string().default('gemini-2.5-flash'),
  GEMINI_DAILY_TOKEN_BUDGET: z.coerce.number().int().positive().default(500000),

  OPENAI_API_KEY: z.string().optional().default(''),
  OPENAI_FALLBACK_MODEL: z.string().default('gpt-4o-mini'),

  GITHUB_TOKEN: z.string().optional().default(''),
  GITHUB_USERNAME: z.string().optional().default(''),

  EMAIL_PROVIDER: z.enum(['smtp', 'gmail']).default('smtp'),
  ALERT_RECIPIENT_EMAIL: z.string().optional().default(''),
  SMTP_HOST: z.string().optional().default('smtp.gmail.com'),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_USER: z.string().optional().default(''),
  SMTP_PASS: z.string().optional().default(''),
  SMTP_FROM: z.string().optional().default('DevPilot AI <noreply@devpilot.local>'),
  GMAIL_CLIENT_ID: z.string().optional().default(''),
  GMAIL_CLIENT_SECRET: z.string().optional().default(''),
  GMAIL_REFRESH_TOKEN: z.string().optional().default(''),

  WHATSAPP_PROVIDER: z.enum(['cloud_api', 'twilio']).default('cloud_api'),
  ALERT_RECIPIENT_WHATSAPP: z.string().optional().default(''),
  WHATSAPP_CLOUD_ACCESS_TOKEN: z.string().optional().default(''),
  WHATSAPP_PHONE_NUMBER_ID: z.string().optional().default(''),
  WHATSAPP_TEMPLATE_NAME: z.string().default('devpilot_daily_report'),
  WHATSAPP_TEMPLATE_LANG: z.string().default('en_US'),
  TWILIO_ACCOUNT_SID: z.string().optional().default(''),
  TWILIO_AUTH_TOKEN: z.string().optional().default(''),
  TWILIO_WHATSAPP_FROM: z.string().optional().default(''),

  GOOGLE_CALENDAR_CLIENT_ID: z.string().optional().default(''),
  GOOGLE_CALENDAR_CLIENT_SECRET: z.string().optional().default(''),
  GOOGLE_CALENDAR_REFRESH_TOKEN: z.string().optional().default(''),
  NOTION_API_KEY: z.string().optional().default(''),
  TELEGRAM_BOT_TOKEN: z.string().optional().default(''),
  TELEGRAM_CHAT_ID: z.string().optional().default(''),

  DEVINTEL_CRITICAL_SCORE_THRESHOLD: z.coerce.number().int().min(0).max(100).default(85),
  OPPORTUNITY_ALERT_SCORE_THRESHOLD: z.coerce.number().int().min(0).max(100).default(80),
  MAX_EVENT_ALERTS_PER_DAY: z.coerce.number().int().positive().default(8),
  PROJECT_INACTIVITY_DAYS: z.coerce.number().int().positive().default(5),
});

export type EnvConfig = z.infer<typeof envSchema>;

export const env: EnvConfig = envSchema.parse(process.env);
