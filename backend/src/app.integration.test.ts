import http from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from './app.js';

let server: http.Server;
let baseUrl: string;

beforeAll(async () => {
  const app = createApp();
  server = http.createServer(app);
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });
  const addr = server.address();
  if (typeof addr === 'object' && addr) {
    baseUrl = `http://127.0.0.1:${addr.port}`;
  }
});

afterAll(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });
});

describe('API integration tests', () => {
  it('GET /health returns structured health status', async () => {
    const res = await fetch(`${baseUrl}/health`);
    expect([200, 503]).toContain(res.status);
    const body = (await res.json()) as { service: string; timezone: string; db: { ok: boolean } };
    expect(body.service).toBe('devpilot-backend');
    expect(body.timezone).toBe('Asia/Kolkata');
    expect(typeof body.db.ok).toBe('boolean');
  });

  it('POST /api/internal/jobs/devintel rejects missing or invalid secret with 401', async () => {
    const resNoAuth = await fetch(`${baseUrl}/api/internal/jobs/devintel`, { method: 'POST' });
    expect(resNoAuth.status).toBe(401);

    const resWrongAuth = await fetch(`${baseUrl}/api/internal/jobs/devintel`, {
      method: 'POST',
      headers: { 'x-internal-secret': 'wrong-secret' },
    });
    expect(resWrongAuth.status).toBe(401);
  });

  it('PATCH /api/v1/profile validates input with Zod and returns 400 on invalid hours', async () => {
    const res = await fetch(`${baseUrl}/api/v1/profile`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ weekday_hours: 99 }),
    });
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe('Validation failed');
  });

  it('POST /api/v1/devintel/repositories validates owner/repo format', async () => {
    const res = await fetch(`${baseUrl}/api/v1/devintel/repositories`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ full_name: 'invalid-repo-format' }),
    });
    expect(res.status).toBe(400);
  });

  it('POST /api/v1/performance/tasks validates task payload', async () => {
    const res = await fetch(`${baseUrl}/api/v1/performance/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'A', estimated_minutes: 99999 }),
    });
    expect(res.status).toBe(400);
  });
});
