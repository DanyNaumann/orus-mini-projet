import { describe, expect, it } from 'vitest';
import { TRPCError } from '@trpc/server';
import { ensureExpectedVersion, nouveauEvent } from '../../src/server/trpc/helpers.js';
import { projetterContrat } from '../../src/server/projection/projection.js';
import { projetterDevis } from '../../src/server/projection/devisProjection.js';
import type {
  AvenantSigne,
  ContratEvent,
  ContratResilie,
  ContratSouscrit,
  DevisAccepte,
  DevisCree,
  DevisEvent,
  SinistreDeclare,
} from '../../src/server/events/events.js';

// ---------------------------------------------------------------------------
// Helpers de fabrication d'events — réplicats minimaux des tests existants
// pour ne pas créer de dépendance inversée.
// ---------------------------------------------------------------------------

function souscrit(streamId: string, version = 1): ContratSouscrit {
  return {
    eventId: `${streamId}-v${version}`,
    streamId,
    version,
    occurredAt: new Date('2026-01-01T00:00:00Z'),
    type: 'ContratSouscrit',
    souscripteur: { nom: 'ACME', siret: '12345678901234' },
    garanties: [{ code: 'RC_PRO', plafond: 100_000, franchise: 500 }],
    prime: 720,
  };
}

function avenant(streamId: string, version: number): AvenantSigne {
  return {
    eventId: `${streamId}-v${version}`,
    streamId,
    version,
    occurredAt: new Date('2026-02-01T00:00:00Z'),
    type: 'AvenantSigne',
    avenantId: `${streamId}-av${version}`,
    garantiesAjoutees: [],
    garantiesRetirees: [],
    nouvellePrime: 800,
  };
}

function resilie(streamId: string, version: number): ContratResilie {
  return {
    eventId: `${streamId}-v${version}`,
    streamId,
    version,
    occurredAt: new Date('2026-03-01T00:00:00Z'),
    type: 'ContratResilie',
    motif: 'fin',
  };
}

function sinistreDeclare(streamId: string, version: number): SinistreDeclare {
  return {
    eventId: `${streamId}-v${version}`,
    streamId,
    version,
    occurredAt: new Date('2026-02-15T00:00:00Z'),
    type: 'SinistreDeclare',
    sinistreId: `${streamId}-s${version}`,
    typeSinistre: 'dommage_tiers',
    description: 'description suffisamment longue pour passer la validation Zod',
    dateSurvenance: new Date('2026-02-14T00:00:00Z'),
  };
}

function devisCree(streamId: string, version = 1): DevisCree {
  return {
    eventId: `${streamId}-v${version}`,
    streamId,
    version,
    occurredAt: new Date('2026-01-01T00:00:00Z'),
    type: 'DevisCree',
    souscripteurPropose: { nom: 'ACME', siret: '12345678901234', secteurActivite: 'Services' },
    garantiesProposees: [{ code: 'RC_PRO', plafond: 100_000, franchise: 500 }],
    primeProposee: 500,
  };
}

function devisAccepte(streamId: string, version: number): DevisAccepte {
  return {
    eventId: `${streamId}-v${version}`,
    streamId,
    version,
    occurredAt: new Date('2026-02-01T00:00:00Z'),
    type: 'DevisAccepte',
  };
}

// ---------------------------------------------------------------------------
// nouveauEvent : embarquage du requestId dans metadata
// ---------------------------------------------------------------------------

describe('nouveauEvent', () => {
  it('embarque le requestId dans metadata quand fourni', () => {
    const e = nouveauEvent('stream-1', 2, 'req-abc');
    expect(e.metadata).toEqual({ requestId: 'req-abc' });
    expect(e.streamId).toBe('stream-1');
    expect(e.version).toBe(2);
  });

  it("n'ajoute pas de metadata quand requestId est omis", () => {
    const e = nouveauEvent('stream-1', 1);
    expect(e.metadata).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// ensureExpectedVersion : contrôle optimiste de concurrence
// ---------------------------------------------------------------------------

describe('ensureExpectedVersion', () => {
  it('ne fait rien si expectedVersion est undefined', () => {
    expect(() => ensureExpectedVersion([souscrit('C1')], undefined, 'C1')).not.toThrow();
  });

  it('passe quand expectedVersion correspond à events.length', () => {
    const events: ContratEvent[] = [souscrit('C1', 1), avenant('C1', 2)];
    expect(() => ensureExpectedVersion(events, 2, 'C1')).not.toThrow();
  });

  it('lève un TRPCError CONFLICT quand le stream a avancé', () => {
    const events: ContratEvent[] = [souscrit('C1', 1), avenant('C1', 2)];
    let caught: unknown;
    try {
      ensureExpectedVersion(events, 1, 'C1');
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(TRPCError);
    expect((caught as TRPCError).code).toBe('CONFLICT');
    expect((caught as TRPCError).message).toMatch(/v1/);
    expect((caught as TRPCError).message).toMatch(/v2/);
  });

  it("lève aussi si le client attend une version qui n'est pas encore atteinte", () => {
    // Cas symétrique : le client a sauté une version (improbable mais protégeons-nous)
    const events: ContratEvent[] = [souscrit('C1', 1)];
    expect(() => ensureExpectedVersion(events, 2, 'C1')).toThrow(TRPCError);
  });
});

// ---------------------------------------------------------------------------
// Projection : la version reflète le dernier event appliqué
// ---------------------------------------------------------------------------

describe('projetterContrat — version', () => {
  it('reflète la version du dernier event après une chaîne souscrire/avenant/sinistre/resilie', () => {
    const events: ContratEvent[] = [
      souscrit('C1', 1),
      avenant('C1', 2),
      sinistreDeclare('C1', 3),
      resilie('C1', 4),
    ];
    const state = projetterContrat(events);
    expect(state?.version).toBe(4);
  });

  it('vaut 1 après la seule souscription', () => {
    expect(projetterContrat([souscrit('C1')])?.version).toBe(1);
  });
});

describe('projetterDevis — version', () => {
  it('reflète la version du dernier event après création + acceptation', () => {
    const events: DevisEvent[] = [devisCree('D1', 1), devisAccepte('D1', 2)];
    const state = projetterDevis(events);
    expect(state?.version).toBe(2);
  });
});
