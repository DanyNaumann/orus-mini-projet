import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { nanoid } from 'nanoid';
import { router, publicProcedure } from '../init.js';
import {
  ensureContratActif,
  ensureExpectedVersion,
  nouveauEvent,
  safeAppendEvent,
  withIdempotency,
} from '../helpers.js';
import { readAllStreams, readStream } from '../../eventStore/eventStore.js';
import { loadSnapshot } from '../../eventStore/snapshots.js';
import {
  projetterContrat,
  projetterContratDepuis,
  type ContratState,
} from '../../projection/projection.js';
import { snapshotterContratSiBesoin } from '../../snapshots/contratSnapshot.js';
import type {
  AvenantSigne,
  ContratEvent,
  ContratResilie,
  ContratSouscrit,
} from '../../events/events.js';

const GarantieCodeSchema = z.enum(['RC_PRO', 'MULTI_PRO', 'CYBER', 'DECENNALE']);

const GarantieSchema = z.object({
  code: GarantieCodeSchema,
  plafond: z.number().positive(),
  franchise: z.number().nonnegative(),
});

export const contratRouter = router({
  list: publicProcedure.query(async (): Promise<ContratState[]> => {
    const streams = await readAllStreams();
    const contrats: ContratState[] = [];
    for (const events of streams.values()) {
      if (events[0]?.type !== 'ContratSouscrit') continue;
      const state = projetterContrat(events);
      if (state) contrats.push(state);
    }
    return contrats;
  }),

  getById: publicProcedure
    .input(
      z.object({
        contratId: z.string().min(1),
        asOf: z.coerce.date().optional(),
      }),
    )
    .query(async ({ input }): Promise<ContratState> => {
      // Time-travel : on ne peut pas se servir d'un snapshot dont la version
      // serait postérieure à la date demandée. On retombe sur le replay complet.
      if (input.asOf) {
        const events = await readStream(input.contratId);
        const visibles = events.filter((e) => e.occurredAt <= input.asOf!);
        const state = projetterContrat(visibles);
        if (!state) {
          throw new TRPCError({
            code: 'NOT_FOUND',
            message: `Le contrat ${input.contratId} n'existait pas à cette date.`,
          });
        }
        return state;
      }

      // Chemin "présent" : snapshot + replay des events postérieurs.
      const snapshot = await loadSnapshot<ContratState>(input.contratId);
      const events = snapshot
        ? await readStream(input.contratId, snapshot.version + 1)
        : await readStream(input.contratId);

      const state = snapshot
        ? projetterContratDepuis(snapshot.state, events)
        : projetterContrat(events);

      if (!state) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: `Contrat ${input.contratId} introuvable.`,
        });
      }
      return state;
    }),

  historique: publicProcedure
    .input(
      z.object({
        contratId: z.string().min(1),
      }),
    )
    .query(async ({ input }): Promise<ContratEvent[]> => {
      const events = await readStream(input.contratId);
      if (events.length === 0) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: `Contrat ${input.contratId} introuvable.`,
        });
      }
      // Un stream contrat ne contient par construction que des ContratEvent.
      return events as ContratEvent[];
    }),

  souscrire: publicProcedure
    .input(
      z.object({
        requestId: z.string().uuid(),
        souscripteur: z.object({
          nom: z.string().min(1),
          siret: z.string().length(14),
          secteurActivite: z.enum(['BTP', 'Tech', 'Sante', 'Services', 'Commerce', 'Industrie']),
        }),
        garanties: z.array(GarantieSchema).min(1),
        prime: z.number().positive(),
      }),
    )
    .mutation(async ({ input }): Promise<{ contratId: string; alreadyProcessed: boolean }> => {
      return withIdempotency<{ contratId: string; alreadyProcessed: boolean }>(
        input.requestId,
        (event) => {
          if (event.type !== 'ContratSouscrit') {
            throw new TRPCError({
              code: 'CONFLICT',
              message: `requestId ${input.requestId} déjà utilisé pour un event ${event.type}.`,
            });
          }
          return { contratId: event.streamId, alreadyProcessed: true };
        },
        async () => {
          const contratId = nanoid();
          const event: ContratSouscrit = {
            ...nouveauEvent(contratId, 1, input.requestId),
            type: 'ContratSouscrit',
            souscripteur: input.souscripteur,
            garanties: input.garanties,
            prime: input.prime,
          };
          await safeAppendEvent(event);
          await snapshotterContratSiBesoin(contratId, [], event);
          return { contratId, alreadyProcessed: false };
        },
      );
    }),

  signerAvenant: publicProcedure
    .input(
      z.object({
        requestId: z.string().uuid(),
        contratId: z.string().min(1),
        expectedVersion: z.number().int().positive(),
        garantiesAjoutees: z.array(GarantieSchema),
        garantiesRetirees: z.array(GarantieCodeSchema),
        nouvellePrime: z.number().positive(),
      }),
    )
    .mutation(async ({ input }): Promise<{ avenantId: string; alreadyProcessed: boolean }> => {
      return withIdempotency<{ avenantId: string; alreadyProcessed: boolean }>(
        input.requestId,
        (event) => {
          if (event.type !== 'AvenantSigne') {
            throw new TRPCError({
              code: 'CONFLICT',
              message: `requestId ${input.requestId} déjà utilisé pour un event ${event.type}.`,
            });
          }
          return { avenantId: event.avenantId, alreadyProcessed: true };
        },
        async () => {
          const events = await readStream(input.contratId);
          ensureExpectedVersion(events, input.expectedVersion, input.contratId);
          const state = ensureContratActif(projetterContrat(events), input.contratId);

          const codesActuels = new Set(state.garanties.map((g) => g.code));
          for (const code of input.garantiesRetirees) {
            if (!codesActuels.has(code)) {
              throw new TRPCError({
                code: 'BAD_REQUEST',
                message: `Garantie ${code} non souscrite, impossible à retirer.`,
              });
            }
          }
          for (const g of input.garantiesAjoutees) {
            if (codesActuels.has(g.code)) {
              throw new TRPCError({
                code: 'BAD_REQUEST',
                message: `Garantie ${g.code} déjà souscrite.`,
              });
            }
          }

          const avenantId = nanoid();
          const event: AvenantSigne = {
            ...nouveauEvent(input.contratId, events.length + 1, input.requestId),
            type: 'AvenantSigne',
            avenantId,
            garantiesAjoutees: input.garantiesAjoutees,
            garantiesRetirees: input.garantiesRetirees,
            nouvellePrime: input.nouvellePrime,
          };
          await safeAppendEvent(event);
          await snapshotterContratSiBesoin(input.contratId, events as ContratEvent[], event);
          return { avenantId, alreadyProcessed: false };
        },
      );
    }),

  resilier: publicProcedure
    .input(
      z.object({
        requestId: z.string().uuid(),
        contratId: z.string().min(1),
        expectedVersion: z.number().int().positive(),
        motif: z.string().min(3),
      }),
    )
    .mutation(async ({ input }): Promise<{ alreadyProcessed: boolean }> => {
      return withIdempotency<{ alreadyProcessed: boolean }>(
        input.requestId,
        () => ({ alreadyProcessed: true }),
        async () => {
          const events = await readStream(input.contratId);
          ensureExpectedVersion(events, input.expectedVersion, input.contratId);
          ensureContratActif(projetterContrat(events), input.contratId);

          const event: ContratResilie = {
            ...nouveauEvent(input.contratId, events.length + 1, input.requestId),
            type: 'ContratResilie',
            motif: input.motif,
          };
          await safeAppendEvent(event);
          await snapshotterContratSiBesoin(input.contratId, events as ContratEvent[], event);
          return { alreadyProcessed: false };
        },
      );
    }),
});
