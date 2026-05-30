import type { DevisCree, DomainEvent, Garantie, SecteurActivite } from '../events/events.js';

export type DevisStatut = 'en_cours' | 'accepte' | 'refuse';

export type DevisState = {
  devisId: string;
  souscripteurPropose: {
    nom: string;
    siret: string;
    secteurActivite: SecteurActivite;
  };
  garanties: Garantie[];
  prime: number;
  statut: DevisStatut;
  motifRefus?: string;
  creeLe: Date;
  version: number;
};

function etatInitial(event: DevisCree): DevisState {
  return {
    devisId: event.streamId,
    souscripteurPropose: event.souscripteurPropose,
    garanties: event.garantiesProposees,
    prime: event.primeProposee,
    statut: 'en_cours',
    creeLe: event.occurredAt,
    version: event.version,
  };
}

function appliquerEvent(state: DevisState, event: DomainEvent): DevisState {
  switch (event.type) {
    case 'DevisCree':
      throw new Error(
        `DevisCree ne peut apparaître qu'en première position du stream (stream=${event.streamId}, version=${event.version}).`,
      );

    case 'DevisRevise':
      return {
        ...state,
        garanties: event.garantiesProposees,
        prime: event.primeProposee,
        version: event.version,
      };

    case 'DevisAccepte':
      return { ...state, statut: 'accepte', version: event.version };

    case 'DevisRefuse':
      return { ...state, statut: 'refuse', motifRefus: event.motif, version: event.version };

    default:
      // event est un ContratEvent : ne devrait jamais arriver sur un stream devis
      // (un stream est mono-agrégat par construction).
      throw new Error(
        `Event ${event.type} non attendu sur un stream devis (stream=${event.streamId}).`,
      );
  }
}

export function projetterDevis(events: DomainEvent[]): DevisState | null {
  const premier = events[0];
  if (!premier) return null;

  if (premier.type !== 'DevisCree') {
    return null;
  }

  return events.slice(1).reduce(appliquerEvent, etatInitial(premier));
}
