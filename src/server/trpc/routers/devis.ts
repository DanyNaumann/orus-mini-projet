import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { nanoid } from 'nanoid';
import { router, publicProcedure } from '../init.js';
import {
  ensureDevisEnCours,
  ensureExpectedVersion,
  nouveauEvent,
  safeAppendEvent,
  withIdempotency,
} from '../helpers.js';
import { readAllStreams, readStream } from '../../eventStore/eventStore.js';
import { projetterDevis, type DevisState } from '../../projection/devisProjection.js';
import type {
  DevisAccepte,
  DevisCree,
  DevisEvent,
  DevisRefuse,
  DevisRevise,
} from '../../events/events.js';

const GarantieCodeSchema = z.enum(['RC_PRO', 'MULTI_PRO', 'CYBER', 'DECENNALE']);

const GarantieSchema = z.object({
  code: GarantieCodeSchema,
  plafond: z.number().positive(),
  franchise: z.number().nonnegative(),
});

const SecteurSchema = z.enum(['BTP', 'Tech', 'Sante', 'Services', 'Commerce', 'Industrie']);

export const devisRouter = router({
  list: publicProcedure.query(async (): Promise<DevisState[]> => {
    const streams = await readAllStreams();
    const devis: DevisState[] = [];
    for (const events of streams.values()) {
      // Skip rapide : si ce n'est pas un stream devis, on ne folde même pas.
      if (events[0]?.type !== 'DevisCree') continue;
      const state = projetterDevis(events);
      if (state) devis.push(state);
    }
    // Plus récent en haut.
    return devis.sort((a, b) => b.creeLe.getTime() - a.creeLe.getTime());
  }),

  getById: publicProcedure
    .input(z.object({ devisId: z.string().min(1) }))
    .query(async ({ input }): Promise<DevisState> => {
      const events = await readStream(input.devisId);
      const state = projetterDevis(events);
      if (!state) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: `Devis ${input.devisId} introuvable.`,
        });
      }
      return state;
    }),

  historique: publicProcedure
    .input(z.object({ devisId: z.string().min(1) }))
    .query(async ({ input }): Promise<DevisEvent[]> => {
      const events = await readStream(input.devisId);
      if (events.length === 0 || events[0]?.type !== 'DevisCree') {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: `Devis ${input.devisId} introuvable.`,
        });
      }
      // Un stream devis ne contient par construction que des DevisEvent.
      return events as DevisEvent[];
    }),

  creer: publicProcedure
    .input(
      z.object({
        requestId: z.string().uuid(),
        souscripteurPropose: z.object({
          nom: z.string().min(1),
          siret: z.string().length(14),
          secteurActivite: SecteurSchema,
        }),
        garantiesProposees: z.array(GarantieSchema).min(1),
        primeProposee: z.number().positive(),
      }),
    )
    .mutation(async ({ input }): Promise<{ devisId: string; alreadyProcessed: boolean }> => {
      return withIdempotency<{ devisId: string; alreadyProcessed: boolean }>(
        input.requestId,
        (event) => {
          if (event.type !== 'DevisCree') {
            throw new TRPCError({
              code: 'CONFLICT',
              message: `requestId ${input.requestId} déjà utilisé pour un event ${event.type}.`,
            });
          }
          return { devisId: event.streamId, alreadyProcessed: true };
        },
        async () => {
          const devisId = nanoid();
          const event: DevisCree = {
            ...nouveauEvent(devisId, 1, input.requestId),
            type: 'DevisCree',
            souscripteurPropose: input.souscripteurPropose,
            garantiesProposees: input.garantiesProposees,
            primeProposee: input.primeProposee,
          };
          await safeAppendEvent(event);
          return { devisId, alreadyProcessed: false };
        },
      );
    }),

  reviser: publicProcedure
    .input(
      z.object({
        requestId: z.string().uuid(),
        devisId: z.string().min(1),
        expectedVersion: z.number().int().positive(),
        garantiesProposees: z.array(GarantieSchema).min(1),
        primeProposee: z.number().positive(),
      }),
    )
    .mutation(async ({ input }): Promise<{ alreadyProcessed: boolean }> => {
      return withIdempotency<{ alreadyProcessed: boolean }>(
        input.requestId,
        () => ({ alreadyProcessed: true }),
        async () => {
          const events = await readStream(input.devisId);
          ensureExpectedVersion(events, input.expectedVersion, input.devisId);
          ensureDevisEnCours(projetterDevis(events), input.devisId);

          const event: DevisRevise = {
            ...nouveauEvent(input.devisId, events.length + 1, input.requestId),
            type: 'DevisRevise',
            garantiesProposees: input.garantiesProposees,
            primeProposee: input.primeProposee,
          };
          await safeAppendEvent(event);
          return { alreadyProcessed: false };
        },
      );
    }),

  accepter: publicProcedure
    .input(
      z.object({
        requestId: z.string().uuid(),
        devisId: z.string().min(1),
        expectedVersion: z.number().int().positive(),
      }),
    )
    .mutation(async ({ input }): Promise<{ alreadyProcessed: boolean }> => {
      return withIdempotency<{ alreadyProcessed: boolean }>(
        input.requestId,
        () => ({ alreadyProcessed: true }),
        async () => {
          const events = await readStream(input.devisId);
          ensureExpectedVersion(events, input.expectedVersion, input.devisId);
          ensureDevisEnCours(projetterDevis(events), input.devisId);

          const event: DevisAccepte = {
            ...nouveauEvent(input.devisId, events.length + 1, input.requestId),
            type: 'DevisAccepte',
          };
          await safeAppendEvent(event);
          return { alreadyProcessed: false };
        },
      );
    }),

  refuser: publicProcedure
    .input(
      z.object({
        requestId: z.string().uuid(),
        devisId: z.string().min(1),
        expectedVersion: z.number().int().positive(),
        motif: z.string().min(3),
      }),
    )
    .mutation(async ({ input }): Promise<{ alreadyProcessed: boolean }> => {
      return withIdempotency<{ alreadyProcessed: boolean }>(
        input.requestId,
        () => ({ alreadyProcessed: true }),
        async () => {
          const events = await readStream(input.devisId);
          ensureExpectedVersion(events, input.expectedVersion, input.devisId);
          ensureDevisEnCours(projetterDevis(events), input.devisId);

          const event: DevisRefuse = {
            ...nouveauEvent(input.devisId, events.length + 1, input.requestId),
            type: 'DevisRefuse',
            motif: input.motif,
          };
          await safeAppendEvent(event);
          return { alreadyProcessed: false };
        },
      );
    }),
});
