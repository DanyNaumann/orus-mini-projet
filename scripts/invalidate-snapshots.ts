/**
 * Vide la collection `snapshots`. À lancer après tout changement de logique
 * de projection (bug fix, nouvel event pris en compte, etc.) — les snapshots
 * sont un cache dérivé des events, jamais une source de vérité.
 *
 * Usage : npx tsx scripts/invalidate-snapshots.ts
 *
 * Effet de bord : le prochain getById de chaque contrat rejouera tout son
 * stream depuis l'event 1, puis re-snapshottera selon la stratégie en place.
 */
import { connectMongo, disconnectMongo } from '../src/server/eventStore/mongo.js';
import { deleteAllSnapshots, initSnapshotStore } from '../src/server/eventStore/snapshots.js';

async function main(): Promise<void> {
  await connectMongo();
  await initSnapshotStore();
  const supprimes = await deleteAllSnapshots();
  console.log(`${supprimes} snapshot(s) supprimé(s).`);
  await disconnectMongo();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
