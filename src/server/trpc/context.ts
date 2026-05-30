import type { CreateFastifyContextOptions } from '@trpc/server/adapters/fastify';

export function createContext(_opts: CreateFastifyContextOptions) {
  return {};
}

export type Context = Awaited<ReturnType<typeof createContext>>;
