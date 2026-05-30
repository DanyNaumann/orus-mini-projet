import { TRPCError } from '@trpc/server';
import { nanoid } from 'nanoid';
import {
  appendEvent,
  ConcurrencyError,
  DuplicateRequestError,
  findEventByRequestId,
} from '../eventStore/eventStore.js';
import type { DomainEvent, EventBase } from '../events/events.js';
import type { ContratState } from '../projection/projection.js';
import type { DevisState } from '../projection/devisProjection.js';

/**
 * Métadonnées communes à tout nouvel event (eventId, version, date).
 * Le caller fournit streamId + version, on génère le reste.
 * `requestId` est optionnel mais devrait être fourni pour toute mutation utilisateur.
 */
export function nouveauEvent(streamId: string, version: number, requestId?: string): EventBase {
  return {
    eventId: nanoid(),
    streamId,
    version,
    occurredAt: new Date(),
    ...(requestId ? { metadata: { requestId } } : {}),
  };
}

/**
 * Vérifie que le stream est bien à la version attendue par le client.
 * Permet au front d'éviter d'écraser un avenant concurrent qu'il n'a pas vu.
 * Si expectedVersion est undefined, on saute le check (mutation legacy).
 */
export function ensureExpectedVersion(
  events: ReadonlyArray<DomainEvent>,
  expectedVersion: number | undefined,
  contratId: string,
): void {
  if (expectedVersion === undefined) return;
  const currentVersion = events.length;
  if (currentVersion !== expectedVersion) {
    throw new TRPCError({
      code: 'CONFLICT',
      message: `Le contrat ${contratId} a été modifié depuis votre lecture (vous attendiez v${expectedVersion}, actuel v${currentVersion}). Rechargez et réessayez.`,
    });
  }
}

/**
 * Garantit qu'on opère sur un contrat existant et actif.
 * Lève une TRPCError sémantique sinon.
 */
export function ensureContratActif(state: ContratState | null, contratId: string): ContratState {
  if (!state) {
    throw new TRPCError({
      code: 'NOT_FOUND',
      message: `Contrat ${contratId} introuvable.`,
    });
  }
  if (!state.actif) {
    throw new TRPCError({
      code: 'CONFLICT',
      message: `Contrat ${contratId} déjà résilié.`,
    });
  }
  return state;
}

export function ensureDevisEnCours(state: DevisState | null, devisId: string): DevisState {
  if (!state) {
    throw new TRPCError({
      code: 'NOT_FOUND',
      message: `Devis ${devisId} introuvable.`,
    });
  }
  if (state.statut !== 'en_cours') {
    throw new TRPCError({
      code: 'CONFLICT',
      message: `Devis ${devisId} déjà ${state.statut === 'accepte' ? 'accepté' : 'refusé'}.`,
    });
  }
  return state;
}

/**
 * Append d'un event avec traduction de ConcurrencyError → TRPCError CONFLICT.
 * Toute autre erreur remonte telle quelle.
 */
export async function safeAppendEvent(event: DomainEvent): Promise<void> {
  try {
    await appendEvent(event);
  } catch (err) {
    if (err instanceof ConcurrencyError) {
      throw new TRPCError({
        code: 'CONFLICT',
        message: 'Le contrat a été modifié simultanément. Réessayez.',
        cause: err,
      });
    }
    throw err;
  }
}

/**
 * Enveloppe une mutation pour la rendre idempotente vis-à-vis d'un requestId.
 *
 * Garantit que deux requêtes simultanées portant le même requestId produisent
 * exactement un event dans le stream :
 * - 1er passage : on regarde l'event store ; rien ne sort. On exécute la mutation.
 *   Si entre temps une autre requête a gagné la course (DuplicateRequestError au
 *   moment de l'insertion), on re-fetch l'event original et on renvoie son résultat.
 * - 2e passage : findEventByRequestId trouve l'event ; on extrait le résultat
 *   sans rejouer la moindre règle métier.
 *
 * @param requestId  identifiant idempotent fourni par le client (UUID).
 * @param extract    sait recomposer le résultat de la mutation à partir de l'event
 *                   déjà persisté (typiquement extraire un id agrégat).
 * @param run        exécute la mutation pour de bon (validations + append).
 */
export async function withIdempotency<TResult>(
  requestId: string,
  extract: (event: DomainEvent) => TResult,
  run: () => Promise<TResult>,
): Promise<TResult> {
  const existing = await findEventByRequestId(requestId);
  if (existing) return extract(existing);

  try {
    return await run();
  } catch (err) {
    if (err instanceof DuplicateRequestError) {
      // Course gagnée par une autre requête entre le findOne et l'insertOne :
      // l'event vient d'être inséré, on le récupère et on renvoie son résultat.
      const justInserted = await findEventByRequestId(requestId);
      if (justInserted) return extract(justInserted);
      // En pratique inatteignable : l'index unique a refusé donc l'event existe.
      throw new TRPCError({
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Race condition sur requestId : event manquant après collision.',
        cause: err,
      });
    }
    throw err;
  }
}
