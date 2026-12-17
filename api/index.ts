import type { IncomingMessage, ServerResponse } from 'node:http';

type ExpressHandler = (req: IncomingMessage, res: ServerResponse) => unknown;

let cachedApp: ExpressHandler | null = null;

async function getApp(): Promise<ExpressHandler> {
  if (!cachedApp) {
    const mod = (await import('../backend/dist/app.js')) as { createApp: () => ExpressHandler };
    cachedApp = mod.createApp();
  }
  return cachedApp;
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const app = await getApp();
  return app(req, res);
}
