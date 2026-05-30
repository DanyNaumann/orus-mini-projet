import { describe, expect, it } from 'vitest';
import {
  projetterContrat,
  projetterContratDepuis,
} from '../../src/server/projection/projection.js';
import { SNAPSHOT_EVERY } from '../../src/server/snapshots/contratSnapshot.js';
import type {
  AvenantSigne,
  ContratEvent,
  ContratResilie,
  ContratSouscrit,
  SinistreDeclare,
  SinistreIndemnise,
} from '../../src/server/events/events.js';

// ---------------------------------------------------------------------------
// Fabriques d'events — minimal, déterministe, hors DB.
// ---------------------------------------------------------------------------

function souscrit(streamId: string): ContratSouscrit {
  return {
    eventId: `${streamId}-v1`,
    streamId,
    version: 1,
    occurredAt: new Date('2026-01-01T00:00:00Z'),
    type: 'ContratSouscrit',
    souscripteur: { nom: 'ACME', siret: '12345678901234' },
    garanties: [
      { code: 'RC_PRO', plafond: 1_000_000, franchise: 500 },
      { code: 'MULTI_PRO', plafond: 50_000, franchise: 200 },
    ],
    prime: 720,
  };
}

function avenant(streamId: string, version: number, nouvellePrime = 800): AvenantSigne {
  return {
    eventId: `${streamId}-v${version}`,
    streamId,
    version,
    occurredAt: new Date(`2026-02-${String(version).padStart(2, '0')}T00:00:00Z`),
    type: 'AvenantSigne',
    avenantId: `${streamId}-av${version}`,
    garantiesAjoutees: [],
    garantiesRetirees: [],
    nouvellePrime,
  };
}

function sinistreDeclare(streamId: string, version: number): SinistreDeclare {
  return {
    eventId: `${streamId}-v${version}`,
    streamId,
    version,
    occurredAt: new Date(`2026-03-${String(version).padStart(2, '0')}T00:00:00Z`),
    type: 'SinistreDeclare',
    sinistreId: `${streamId}-s${version}`,
    typeSinistre: 'dommage_tiers',
    description: 'description suffisamment longue pour passer la validation Zod',
    dateSurvenance: new Date(`2026-03-${String(version).padStart(2, '0')}T00:00:00Z`),
  };
}

function sinistreIndemnise(
  streamId: string,
  version: number,
  sinistreId: string,
): SinistreIndemnise {
  return {
    eventId: `${streamId}-v${version}`,
    streamId,
    version,
    occurredAt: new Date(`2026-04-${String(version).padStart(2, '0')}T00:00:00Z`),
    type: 'SinistreIndemnise',
    sinistreId,
    montantIndemnisation: 1500,
  };
}

function resilie(streamId: string, version: number): ContratResilie {
  return {
    eventId: `${streamId}-v${version}`,
    streamId,
    version,
    occurredAt: new Date(`2026-05-${String(version).padStart(2, '0')}T00:00:00Z`),
    type: 'ContratResilie',
    motif: 'fin de relation commerciale',
  };
}

/** Construit un stream de N events : v1 = souscription, v2..N = avenants. */
function streamDeNEvents(streamId: string, n: number): ContratEvent[] {
  const events: ContratEvent[] = [souscrit(streamId)];
  for (let v = 2; v <= n; v++) {
    events.push(avenant(streamId, v, 700 + v));
  }
  return events;
}

// ---------------------------------------------------------------------------
// projetterContratDepuis : équivalence avec replay complet
// ---------------------------------------------------------------------------

describe('projetterContratDepuis', () => {
  it("donne le même état que projetterContrat quand on part d'un snapshot intermédiaire", () => {
    const events = streamDeNEvents('C1', 12);

    // Référence : replay complet.
    const stateComplet = projetterContrat(events);
    expect(stateComplet).not.toBeNull();

    // Sous test : snapshot à v5 + replay v6..v12.
    const snapshot = projetterContrat(events.slice(0, 5));
    expect(snapshot).not.toBeNull();
    const stateRejoue = projetterContratDepuis(snapshot!, events.slice(5));

    expect(stateRejoue).toEqual(stateComplet);
    expect(stateRejoue.version).toBe(12);
  });

  it("renvoie l'état du snapshot inchangé si aucun event postérieur", () => {
    const events = streamDeNEvents('C1', 5);
    const snapshot = projetterContrat(events);
    expect(snapshot).not.toBeNull();

    const state = projetterContratDepuis(snapshot!, []);
    expect(state).toEqual(snapshot);
  });

  it('applique correctement une chaîne mixte declare → indemnise → resilie depuis un snapshot', () => {
    const events: ContratEvent[] = [
      souscrit('C1'),
      avenant('C1', 2),
      sinistreDeclare('C1', 3),
      sinistreIndemnise('C1', 4, 'C1-s3'),
      resilie('C1', 5),
    ];

    const snapshotV2 = projetterContrat(events.slice(0, 2));
    const rejoue = projetterContratDepuis(snapshotV2!, events.slice(2));
    const complet = projetterContrat(events);

    expect(rejoue).toEqual(complet);
    expect(rejoue.actif).toBe(false);
    expect(rejoue.sinistres).toHaveLength(1);
    expect(rejoue.sinistres[0]?.statut).toBe('indemnise');
  });
});

// ---------------------------------------------------------------------------
// Stratégie every-N : sélectionne les bonnes versions
// ---------------------------------------------------------------------------

describe('stratégie de snapshot every-N', () => {
  it('SNAPSHOT_EVERY est une constante exposée et > 1', () => {
    // Si quelqu'un descend SNAPSHOT_EVERY à 1, on snapshotterait à chaque event :
    // dégradation perf nette qui mérite d'être signalée par ce test.
    expect(SNAPSHOT_EVERY).toBeGreaterThan(1);
  });

  it('les versions snapshottées sur 20 events sont les multiples de SNAPSHOT_EVERY', () => {
    const versionsSnapshottees: number[] = [];
    for (let v = 1; v <= 20; v++) {
      if (v % SNAPSHOT_EVERY === 0) versionsSnapshottees.push(v);
    }
    // Avec N=5, on attend 5, 10, 15, 20. Avec N=50, on n'aurait rien sur 20.
    expect(versionsSnapshottees).toEqual([5, 10, 15, 20]);
  });
});
