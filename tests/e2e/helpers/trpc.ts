import { createTRPCClient, httpBatchLink } from '@trpc/client';
import { randomUUID } from 'node:crypto';
import superjson from 'superjson';
import type { AppRouter } from '@server/trpc/router';

// On tape directement Fastify (port 3000), pas via le proxy Vite. Évite une
// indirection inutile pour les tests Node et supprime un point de flakiness :
// Vite peut être prêt avant Fastify, ce qui ferait échouer le seed du premier
// test avec un "fetch failed" immédiat.
const BACKEND_URL = process.env.E2E_BACKEND_URL ?? 'http://localhost:3000';

export const trpc = createTRPCClient<AppRouter>({
  links: [
    httpBatchLink({
      url: `${BACKEND_URL}/trpc`,
      transformer: superjson,
    }),
  ],
});

/**
 * Identifiant lisible et unique par test : suffixe en base36 du timestamp
 * pour éviter les collisions avec des contrats déjà présents dans la DB
 * partagée (on est sur un projet d'apprentissage, pas d'isolation par run).
 */
export function nomUnique(prefix: string): string {
  // Random suffix : Date.now() n'est pas suffisant pour des tests parallèles
  // qui s'exécutent dans la même milliseconde.
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix} ${Date.now().toString(36)}-${rand}`;
}

/** SIRET valide aléatoire (14 chiffres). */
export function siretAleatoire(): string {
  let s = '';
  for (let i = 0; i < 14; i++) s += Math.floor(Math.random() * 10);
  return s;
}

type SouscrireInput = Parameters<typeof trpc.contrat.souscrire.mutate>[0];

/** UUID v4 utilisable comme requestId idempotent dans les mutations de test. */
export function genRequestId(): string {
  return randomUUID();
}

/** Seed d'un contrat via tRPC. Renvoie l'id pour la navigation directe. */
export async function souscrireContrat(
  overrides: Partial<Omit<SouscrireInput, 'requestId'>> = {},
): Promise<{ contratId: string; nom: string }> {
  const nom = overrides.souscripteur?.nom ?? nomUnique('Test SARL');
  const input: SouscrireInput = {
    requestId: genRequestId(),
    souscripteur: {
      nom,
      siret: siretAleatoire(),
      secteurActivite: 'Services',
      ...overrides.souscripteur,
    },
    garanties: overrides.garanties ?? [
      { code: 'RC_PRO', plafond: 1_000_000, franchise: 500 },
      { code: 'MULTI_PRO', plafond: 50_000, franchise: 200 },
    ],
    prime: overrides.prime ?? 720,
  };
  const { contratId } = await trpc.contrat.souscrire.mutate(input);
  return { contratId, nom };
}
