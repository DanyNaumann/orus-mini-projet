const BACKEND_HEALTH = process.env.E2E_BACKEND_HEALTH ?? 'http://localhost:3000/health';
const FRONTEND_URL = process.env.E2E_BASE_URL ?? 'http://localhost:5173';
const TIMEOUT_MS = 60_000;
const POLL_MS = 200;

async function waitFor(url: string, label: string): Promise<void> {
  const deadline = Date.now() + TIMEOUT_MS;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // pas encore prêt, on retente
    }
    await new Promise((r) => setTimeout(r, POLL_MS));
  }
  throw new Error(
    `[e2e setup] ${label} indisponible après ${TIMEOUT_MS}ms (${url}). ` +
      `Lance "pnpm dev" dans un terminal ou laisse Playwright démarrer le webServer.`,
  );
}

export default async function globalSetup(): Promise<void> {
  await Promise.all([
    waitFor(BACKEND_HEALTH, 'Fastify backend'),
    waitFor(FRONTEND_URL, 'Vite frontend'),
  ]);
}
