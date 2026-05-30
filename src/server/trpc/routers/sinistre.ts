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
import { readStream } from '../../eventStore/eventStore.js';
import { projetterContrat } from '../../projection/projection.js';
import { snapshotterContratSiBesoin } from '../../snapshots/contratSnapshot.js';
import type {
  ContratEvent,
  GarantieCode,
  SinistreDeclare,
  SinistreIndemnise,
  TypeSinistre,
} from '../../events/events.js';

const TypeSinistreSchema = z.enum([
  'degat_eaux',
  'incendie',
  'vol',
  'cyber',
  'dommage_tiers',
  'defaut_construction',
]);

/**
 * Table de couverture : quelle garantie doit être souscrite pour qu'un sinistre
 * d'un type donné soit recevable. Source : SPECS.md.
 */
const COUVERTURE: Record<TypeSinistre, GarantieCode> = {
  degat_eaux: 'MULTI_PRO',
  incendie: 'MULTI_PRO',
  vol: 'MULTI_PRO',
  cyber: 'CYBER',
  dommage_tiers: 'RC_PRO',
  defaut_construction: 'DECENNALE',
};

export const sinistreRouter = router({
  declarer: publicProcedure
    .input(
      z.object({
        requestId: z.string().uuid(),
        contratId: z.string().min(1),
        expectedVersion: z.number().int().positive(),
        typeSinistre: TypeSinistreSchema,
        description: z.string().min(20),
        dateSurvenance: z.coerce.date(),
      }),
    )
    .mutation(async ({ input }): Promise<{ sinistreId: string; alreadyProcessed: boolean }> => {
      return withIdempotency<{ sinistreId: string; alreadyProcessed: boolean }>(
        input.requestId,
        (event) => {
          if (event.type !== 'SinistreDeclare') {
            throw new TRPCError({
              code: 'CONFLICT',
              message: `requestId ${input.requestId} déjà utilisé pour un event ${event.type}.`,
            });
          }
          return { sinistreId: event.sinistreId, alreadyProcessed: true };
        },
        async () => {
          const events = await readStream(input.contratId);
          ensureExpectedVersion(events, input.expectedVersion, input.contratId);
          const state = ensureContratActif(projetterContrat(events), input.contratId);

          const garantieRequise = COUVERTURE[input.typeSinistre];
          const couvert = state.garanties.some((g) => g.code === garantieRequise);
          if (!couvert) {
            throw new TRPCError({
              code: 'BAD_REQUEST',
              message: `Sinistre ${input.typeSinistre} non couvert : garantie ${garantieRequise} non souscrite.`,
            });
          }

          const sinistreId = nanoid();
          const event: SinistreDeclare = {
            ...nouveauEvent(input.contratId, events.length + 1, input.requestId),
            type: 'SinistreDeclare',
            sinistreId,
            typeSinistre: input.typeSinistre,
            description: input.description,
            dateSurvenance: input.dateSurvenance,
          };
          await safeAppendEvent(event);
          await snapshotterContratSiBesoin(input.contratId, events as ContratEvent[], event);
          return { sinistreId, alreadyProcessed: false };
        },
      );
    }),

  indemniser: publicProcedure
    .input(
      z.object({
        requestId: z.string().uuid(),
        contratId: z.string().min(1),
        expectedVersion: z.number().int().positive(),
        sinistreId: z.string().min(1),
        montantIndemnisation: z.number().positive(),
      }),
    )
    .mutation(async ({ input }): Promise<{ sinistreId: string; alreadyProcessed: boolean }> => {
      return withIdempotency<{ sinistreId: string; alreadyProcessed: boolean }>(
        input.requestId,
        (event) => {
          if (event.type !== 'SinistreIndemnise') {
            throw new TRPCError({
              code: 'CONFLICT',
              message: `requestId ${input.requestId} déjà utilisé pour un event ${event.type}.`,
            });
          }
          return { sinistreId: event.sinistreId, alreadyProcessed: true };
        },
        async () => {
          const events = await readStream(input.contratId);
          ensureExpectedVersion(events, input.expectedVersion, input.contratId);
          const state = ensureContratActif(projetterContrat(events), input.contratId);

          const sinistre = state.sinistres.find((s) => s.id === input.sinistreId);
          if (!sinistre) {
            throw new TRPCError({
              code: 'NOT_FOUND',
              message: `Sinistre ${input.sinistreId} introuvable sur le contrat ${input.contratId}.`,
            });
          }
          if (sinistre.statut !== 'declare') {
            throw new TRPCError({
              code: 'CONFLICT',
              message: `Sinistre déjà ${sinistre.statut === 'indemnise' ? 'indemnisé' : 'refusé'}.`,
            });
          }

          const garantieRequise = COUVERTURE[sinistre.type];
          const garantie = state.garanties.find((g) => g.code === garantieRequise);
          // Cas réel : un avenant a pu retirer la garantie entre la déclaration et l'indemnisation.
          if (!garantie) {
            throw new TRPCError({
              code: 'BAD_REQUEST',
              message: `Garantie ${garantieRequise} non souscrite, indemnisation impossible.`,
            });
          }
          if (input.montantIndemnisation > garantie.plafond) {
            throw new TRPCError({
              code: 'BAD_REQUEST',
              message: `Montant ${input.montantIndemnisation} € dépasse le plafond ${garantie.plafond} € de la garantie ${garantieRequise}.`,
            });
          }

          const event: SinistreIndemnise = {
            ...nouveauEvent(input.contratId, events.length + 1, input.requestId),
            type: 'SinistreIndemnise',
            sinistreId: input.sinistreId,
            montantIndemnisation: input.montantIndemnisation,
          };
          await safeAppendEvent(event);
          await snapshotterContratSiBesoin(input.contratId, events as ContratEvent[], event);
          return { sinistreId: input.sinistreId, alreadyProcessed: false };
        },
      );
    }),
});
