import Fastify from 'fastify';
import cors from '@fastify/cors';
import { fastifyTRPCPlugin } from '@trpc/server/adapters/fastify';
import type { FastifyTRPCPluginOptions } from '@trpc/server/adapters/fastify';
import { appRouter, type AppRouter } from './trpc/router.js';
import { createContext } from './trpc/context.js';
import { connectMongo, disconnectMongo } from './eventStore/mongo.js';
import { initEventStore } from './eventStore/eventStore.js';
import { initSnapshotStore } from './eventStore/snapshots.js';

const PORT = Number(process.env.PORT ?? 3000);
const HOST = process.env.HOST ?? '0.0.0.0';

async function start() {
  await connectMongo();
  await initEventStore();
  await initSnapshotStore();

  const fastify = Fastify({
    logger: true,
    routerOptions: { maxParamLength: 5000 },
  });

  const corsOrigins = (process.env.CORS_ORIGIN ?? 'http://localhost:5173')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  await fastify.register(cors, { origin: corsOrigins });

  await fastify.register(fastifyTRPCPlugin, {
    prefix: '/trpc',
    trpcOptions: {
      router: appRouter,
      createContext,
      onError({ path, error }) {
        fastify.log.error({ path, error }, 'tRPC error');
      },
    } satisfies FastifyTRPCPluginOptions<AppRouter>['trpcOptions'],
  });

  fastify.get('/health', async () => ({ status: 'ok' }));

  await fastify.listen({ port: PORT, host: HOST });

  const shutdown = async () => {
    await fastify.close();
    await disconnectMongo();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start().catch((err) => {
  console.error(err);
  process.exit(1);
});
