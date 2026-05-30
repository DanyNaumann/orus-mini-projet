import { describe, expect, it } from 'vitest';
import {
  projetterPrimesParMois,
  projetterSinistraliteParType,
} from '../../src/server/projection/projection.js';
import type {
  AvenantSigne,
  ContratEvent,
  ContratResilie,
  ContratSouscrit,
  SinistreDeclare,
} from '../../src/server/events/events.js';

function souscrit(streamId: string, prime: number, occurredAt: Date, version = 1): ContratSouscrit {
  return {
    eventId: `${streamId}-v${version}`,
    streamId,
    version,
    occurredAt,
    type: 'ContratSouscrit',
    souscripteur: { nom: 'ACME', siret: '12345678901234' },
    garanties: [{ code: 'RC_PRO', plafond: 100000, franchise: 500 }],
    prime,
  };
}

function avenant(
  streamId: string,
  nouvellePrime: number,
  occurredAt: Date,
  version: number,
): AvenantSigne {
  return {
    eventId: `${streamId}-v${version}`,
    streamId,
    version,
    occurredAt,
    type: 'AvenantSigne',
    avenantId: `${streamId}-av`,
    garantiesAjoutees: [],
    garantiesRetirees: [],
    nouvellePrime,
  };
}

function sinistre(
  streamId: string,
  typeSinistre: SinistreDeclare['typeSinistre'],
  occurredAt: Date,
  version: number,
  sinistreId = `${streamId}-s${version}`,
): SinistreDeclare {
  return {
    eventId: `${streamId}-v${version}`,
    streamId,
    version,
    occurredAt,
    type: 'SinistreDeclare',
    sinistreId,
    typeSinistre,
    description: 'description suffisamment longue pour passer',
    dateSurvenance: occurredAt,
  };
}

function resilie(streamId: string, occurredAt: Date, version: number): ContratResilie {
  return {
    eventId: `${streamId}-v${version}`,
    streamId,
    version,
    occurredAt,
    type: 'ContratResilie',
    motif: 'fin de relation commerciale',
  };
}

describe('projetterSinistraliteParType', () => {
  it('retourne une Map vide quand il n y a aucun event', () => {
    expect(projetterSinistraliteParType([])).toEqual(new Map());
  });

  it('ignore les events autres que SinistreDeclare', () => {
    const events: ContratEvent[] = [
      souscrit('C1', 1000, new Date('2026-01-15T10:00:00Z')),
      avenant('C1', 1200, new Date('2026-03-15T10:00:00Z'), 2),
      resilie('C1', new Date('2026-04-15T10:00:00Z'), 3),
    ];
    expect(projetterSinistraliteParType(events).size).toBe(0);
  });

  it('agrège par typeSinistre et dédoublonne contratsImpactes', () => {
    const events: ContratEvent[] = [
      souscrit('C1', 1000, new Date('2026-01-15T10:00:00Z')),
      souscrit('C2', 2000, new Date('2026-01-16T10:00:00Z')),
      sinistre('C1', 'degat_eaux', new Date('2026-02-01T10:00:00Z'), 2),
      sinistre('C1', 'degat_eaux', new Date('2026-02-10T10:00:00Z'), 3, 'C1-s-bis'),
      sinistre('C2', 'degat_eaux', new Date('2026-02-15T10:00:00Z'), 2),
      sinistre('C2', 'cyber', new Date('2026-03-01T10:00:00Z'), 3),
    ];

    const projection = projetterSinistraliteParType(events);

    const degatsEaux = projection.get('degat_eaux');
    expect(degatsEaux?.nombre).toBe(3);
    expect(degatsEaux?.contratsImpactes).toEqual(new Set(['C1', 'C2']));

    const cyber = projection.get('cyber');
    expect(cyber?.nombre).toBe(1);
    expect(cyber?.contratsImpactes).toEqual(new Set(['C2']));
  });
});

describe('projetterPrimesParMois', () => {
  it('retourne une Map vide quand il n y a aucun event', () => {
    expect(projetterPrimesParMois([])).toEqual(new Map());
  });

  it('somme les primes des ContratSouscrit par mois (UTC)', () => {
    const events: ContratEvent[] = [
      souscrit('C1', 1000, new Date('2026-01-15T10:00:00Z')),
      souscrit('C2', 2500, new Date('2026-01-20T10:00:00Z')),
      souscrit('C3', 800, new Date('2026-02-01T10:00:00Z')),
    ];

    const projection = projetterPrimesParMois(events);
    expect(projection.get('2026-01')).toBe(3500);
    expect(projection.get('2026-02')).toBe(800);
  });

  it('option A : un avenant ajoute la nouvelle prime au mois de l avenant', () => {
    const events: ContratEvent[] = [
      souscrit('C1', 1000, new Date('2026-01-15T10:00:00Z')),
      avenant('C1', 1500, new Date('2026-03-10T10:00:00Z'), 2),
    ];

    const projection = projetterPrimesParMois(events);
    // Janvier : la prime initiale
    expect(projection.get('2026-01')).toBe(1000);
    // Mars : la NOUVELLE prime entière (pas le delta de 500)
    expect(projection.get('2026-03')).toBe(1500);
  });

  it('ignore ContratResilie et SinistreDeclare', () => {
    const events: ContratEvent[] = [
      souscrit('C1', 1000, new Date('2026-01-15T10:00:00Z')),
      sinistre('C1', 'degat_eaux', new Date('2026-01-20T10:00:00Z'), 2),
      resilie('C1', new Date('2026-01-25T10:00:00Z'), 3),
    ];

    const projection = projetterPrimesParMois(events);
    expect(projection.size).toBe(1);
    expect(projection.get('2026-01')).toBe(1000);
  });

  it('utilise le mois UTC, pas le mois local', () => {
    // 23h45 le 31 janvier UTC = 00h45 le 1er février en CET — on doit garder janvier
    const events: ContratEvent[] = [souscrit('C1', 1000, new Date('2026-01-31T23:45:00Z'))];
    expect(projetterPrimesParMois(events).get('2026-01')).toBe(1000);
  });
});
