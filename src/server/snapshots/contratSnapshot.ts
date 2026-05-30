import { saveSnapshot } from '../eventStore/snapshots.js';
import { projetterContrat } from '../projection/projection.js';
import type { ContratEvent } from '../events/events.js';

/**
 * Stratégie de snapshot du contrat : un snapshot tous les N events appliqués
 * à un même stream. 5 plutôt que 50 pour rendre la stratégie observable
 * rapidement en test/dev. À reconsidérer (ratio coût lecture / coût upsert)
 * si les volumes augmentent.
 */
export const SNAPSHOT_EVERY = 5;

/**
 * Si la version du dernier event franchit un multiple de SNAPSHOT_EVERY, upsert
 * un snapshot. On reprojette en mémoire à partir des events déjà chargés par le
 * command handler — pas de re-lecture Mongo.
 *
 * NB : un snapshot est un cache. En cas de bug de projection, on vide la
 * collection via scripts/invalidate-snapshots.ts et le système se recalcule.
 */
export async function snapshotterContratSiBesoin(
  streamId: string,
  eventsAvant: ReadonlyArray<ContratEvent>,
  nouvelEvent: ContratEvent,
): Promise<void> {
  if (nouvelEvent.version % SNAPSHOT_EVERY !== 0) return;
  const state = projetterContrat([...eventsAvant, nouvelEvent]);
  if (!state) return; // stream qui ne commence pas par ContratSouscrit — invariant violé
  await saveSnapshot(streamId, state, nouvelEvent.version);
}
