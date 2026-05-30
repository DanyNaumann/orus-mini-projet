import type { Collection, Document } from 'mongodb';
import { getDb } from './mongo.js';

/**
 * Snapshot = cache d'un état projeté à une version donnée du stream.
 *
 * Règle d'or : un snapshot N'EST PAS la source de vérité — c'est un cache
 * dérivé des events. Si la logique de projection change, on vide la collection
 * (cf. scripts/invalidate-snapshots.ts) et le système se recalcule au prochain
 * passage. Aucune mutation ne lit ni n'écrit un snapshot : seules les lectures
 * (et la lecture interne déclenchée par une mutation pour appender) les utilisent.
 */
export type Snapshot<TState> = {
  streamId: string;
  state: TState;
  /** Version du dernier event inclus dans l'état snapshotté. */
  version: number;
  createdAt: Date;
};

const COLLECTION_NAME = 'snapshots';

function snapshots<TState>(): Collection<Snapshot<TState> & Document> {
  return getDb().collection<Snapshot<TState> & Document>(COLLECTION_NAME);
}

export async function initSnapshotStore(): Promise<void> {
  // Un snapshot par stream. L'index unique sert aussi de garantie pour l'upsert.
  await snapshots().createIndex({ streamId: 1 }, { unique: true });
}

export async function saveSnapshot<TState>(
  streamId: string,
  state: TState,
  version: number,
): Promise<void> {
  const doc: Snapshot<TState> = {
    streamId,
    state,
    version,
    createdAt: new Date(),
  };
  await snapshots<TState>().updateOne({ streamId }, { $set: doc }, { upsert: true });
}

export async function loadSnapshot<TState>(streamId: string): Promise<Snapshot<TState> | null> {
  const doc = await snapshots<TState>().findOne({ streamId }, { projection: { _id: 0 } });
  return (doc as Snapshot<TState> | null) ?? null;
}

/**
 * Vide toute la collection de snapshots. Sûr : les snapshots sont dérivés des
 * events, donc le système se recalcule au prochain getById. Utilisé par
 * scripts/invalidate-snapshots.ts après une modification de projection.
 */
export async function deleteAllSnapshots(): Promise<number> {
  const result = await snapshots().deleteMany({});
  return result.deletedCount;
}
