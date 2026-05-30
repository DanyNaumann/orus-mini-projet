import { createRootRoute, createRoute, createRouter, Outlet } from '@tanstack/react-router';
import { z } from 'zod';
import { RootLayout } from './routes/__root';
import { HomePage } from './routes/home';
import { ContratsListPage } from './routes/contrats-list';
import { ContratDetailPage } from './routes/contrat-detail';
import { ActuariatPage } from './routes/actuariat';
import { DevisListPage } from './routes/devis-list';
import { DevisDetailPage } from './routes/devis-detail';

const rootRoute = createRootRoute({
  component: () => (
    <RootLayout>
      <Outlet />
    </RootLayout>
  ),
});

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: HomePage,
});

const contratsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/contrats',
  component: ContratsListPage,
});

const contratDetailSearchSchema = z.object({
  onglet: z.enum(['garanties', 'sinistres', 'historique']).catch('garanties'),
  asOf: z.coerce.date().optional(),
});

const contratDetailRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/contrats/$contratId',
  validateSearch: contratDetailSearchSchema,
  component: ContratDetailPage,
});

const actuariatRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/actuariat',
  component: ActuariatPage,
});

const devisRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/devis',
  component: DevisListPage,
});

const devisDetailRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/devis/$devisId',
  component: DevisDetailPage,
});

const routeTree = rootRoute.addChildren([
  indexRoute,
  contratsRoute,
  contratDetailRoute,
  actuariatRoute,
  devisRoute,
  devisDetailRoute,
]);

export const router = createRouter({ routeTree });
