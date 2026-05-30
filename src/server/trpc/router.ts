import { router, publicProcedure } from './init.js';
import { contratRouter } from './routers/contrat.js';
import { sinistreRouter } from './routers/sinistre.js';
import { actuariatRouter } from './routers/actuariat.js';
import { devisRouter } from './routers/devis.js';

export const appRouter = router({
  ping: publicProcedure.query(() => ({ ok: true, at: new Date().toISOString() })),
  contrat: contratRouter,
  sinistre: sinistreRouter,
  actuariat: actuariatRouter,
  devis: devisRouter,
});

export type AppRouter = typeof appRouter;
