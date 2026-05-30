import type { Collection } from 'mongodb';
import { MongoServerError } from 'mongodb';
import { getDb } from './mongo.js';
import type { DomainEvent } from '../events/events.js';

const COLLECTION_NAME = 'events';
const DUPLICATE_KEY_ERROR_CODE = 11000;

export class ConcurrencyError extends Error {
  constructor(
    public readonly streamId: string,
    public readonly version: number,
  ) {
    super(`Version ${version} déjà présente sur le stream ${streamId}.`);
    this.name = 'ConcurrencyError';
  }
}

/**
 * Levée quand deux requêtes concurrentes portent le même requestId : la première
 * a déjà inséré son event, la seconde rebondit sur l'index unique.
 */
export class DuplicateRequestError extends Error {
  constructor(public readonly requestId: string) {
    super(`requestId ${requestId} déjà utilisé.`);
    this.name = 'DuplicateRequestError';
  }
}

function events(): Collection<DomainEvent> {
  return getDb().collection<DomainEvent>(COLLECTION_NAME);
}

export async function initEventStore(): Promise<void> {
  // Index unique : lecture rapide d'un stream + concurrence optimiste sur (stream, version).
  await events().createIndex({ streamId: 1, version: 1 }, { unique: true });
  // Index unique partiel sur metadata.requestId : garantit l'idempotence des mutations
  // côté client. Partiel car les events historiques (ou seedés) peuvent ne pas en porter.
  await events().createIndex(
    { 'metadata.requestId': 1 },
    {
      unique: true,
      partialFilterExpression: { 'metadata.requestId': { $exists: true } },
      name: 'unique_request_id',
    },
  );
}

function isDuplicateRequestIdError(err: MongoServerError): boolean {
  // MongoServerError.keyPattern contient les champs en conflit pour 11000.
  const keyPattern = (err as unknown as { keyPattern?: Record<string, unknown> }).keyPattern;
  return Boolean(keyPattern && 'metadata.requestId' in keyPattern);
}

export async function appendEvent(event: DomainEvent): Promise<void> {
  try {
    await events().insertOne({ ...event });
  } catch (err) {
    if (err instanceof MongoServerError && err.code === DUPLICATE_KEY_ERROR_CODE) {
      if (isDuplicateRequestIdError(err) && event.metadata?.requestId) {
        throw new DuplicateRequestError(event.metadata.requestId);
      }
      throw new ConcurrencyError(event.streamId, event.version);
    }
    throw err;
  }
}

/**
 * Cherche un event déjà persisté pour un requestId donné. Utilisé en amont d'une
 * mutation pour renvoyer le résultat précédent sans rejouer le command handler.
 */
export async function findEventByRequestId(requestId: string): Promise<DomainEvent | null> {
  const doc = await events().findOne(
    { 'metadata.requestId': requestId },
    { projection: { _id: 0 } },
  );
  return (doc as DomainEvent | null) ?? null;
}

/**
 * Lit les events d'un stream, optionnellement à partir d'une version donnée.
 * `fromVersion` est inclusif : passe `snapshot.version + 1` pour ne récupérer
 * que ce qui s'est passé après un snapshot.
 */
export async function readStream(streamId: string, fromVersion?: number): Promise<DomainEvent[]> {
  const filter: Record<string, unknown> = { streamId };
  if (fromVersion !== undefined) {
    filter.version = { $gte: fromVersion };
  }
  const docs = await events()
    .find(filter, { projection: { _id: 0 } })
    .sort({ version: 1 })
    .toArray();
  return docs as DomainEvent[];
}

export async function readAllEvents(): Promise<DomainEvent[]> {
  const docs = await events()
    .find({}, { projection: { _id: 0 } })
    .sort({ occurredAt: 1, streamId: 1, version: 1 })
    .toArray();
  return docs as DomainEvent[];
}

export async function readAllStreams(): Promise<Map<string, DomainEvent[]>> {
  const docs = await events()
    .find({}, { projection: { _id: 0 } })
    .sort({ streamId: 1, version: 1 })
    .toArray();

  const streams = new Map<string, DomainEvent[]>();
  for (const doc of docs as DomainEvent[]) {
    const stream = streams.get(doc.streamId);
    if (stream) {
      stream.push(doc);
    } else {
      streams.set(doc.streamId, [doc]);
    }
  }
  return streams;
}
