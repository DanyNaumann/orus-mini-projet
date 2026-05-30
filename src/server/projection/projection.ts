import type {
  ContratSouscrit,
  DomainEvent,
  Garantie,
  SecteurActivite,
  TypeSinistre,
} from '../events/events.js';

export type SinistreState = {
  id: string;
  type: TypeSinistre;
  statut: 'declare' | 'indemnise' | 'refuse';
  montantIndemnisation?: number;
};

export type ContratState = {
  contratId: string;
  souscripteur: { nom: string; siret: string };
  garanties: Garantie[];
  prime: number;
  sinistres: SinistreState[];
  actif: boolean;
  motifResiliation?: string;
  /**
   * Dernière version de l'event store appliquée à cet état. Sert d'`expectedVersion`
   * côté client pour le contrôle optimiste de concurrence sur les mutations.
   */
  version: number;
};

function etatInitial(event: ContratSouscrit): ContratState {
  return {
    contratId: event.streamId,
    souscripteur: event.souscripteur,
    garanties: event.garanties,
    prime: event.prime,
    sinistres: [],
    actif: true,
    version: event.version,
  };
}

function appliquerEvent(state: ContratState, event: DomainEvent): ContratState {
  switch (event.type) {
    case 'ContratSouscrit':
      throw new Error(
        `ContratSouscrit ne peut apparaître qu'en première position du stream (stream=${event.streamId}, version=${event.version}).`,
      );

    case 'AvenantSigne': {
      const codesRetires = new Set(event.garantiesRetirees);
      return {
        ...state,
        garanties: [
          ...state.garanties.filter((g) => !codesRetires.has(g.code)),
          ...event.garantiesAjoutees,
        ],
        prime: event.nouvellePrime,
        version: event.version,
      };
    }

    case 'SinistreDeclare':
      return {
        ...state,
        sinistres: [
          ...state.sinistres,
          { id: event.sinistreId, type: event.typeSinistre, statut: 'declare' },
        ],
        version: event.version,
      };

    case 'ContratResilie':
      return {
        ...state,
        actif: false,
        motifResiliation: event.motif,
        version: event.version,
      };

    case 'SinistreIndemnise':
      return {
        ...state,
        sinistres: state.sinistres.map((s) =>
          s.id === event.sinistreId
            ? { ...s, statut: 'indemnise', montantIndemnisation: event.montantIndemnisation }
            : s,
        ),
        version: event.version,
      };

    default:
      // event est un DevisEvent : ne devrait jamais arriver sur un stream contrat
      // (un stream est mono-agrégat par construction).
      throw new Error(
        `Event ${event.type} non attendu sur un stream contrat (stream=${event.streamId}).`,
      );
  }
}

export function projetterContrat(events: DomainEvent[]): ContratState | null {
  const premier = events[0];
  if (!premier) return null;

  if (premier.type !== 'ContratSouscrit') {
    return null;
  }

  return events.slice(1).reduce(appliquerEvent, etatInitial(premier));
}

/**
 * Reprend une projection à partir d'un état déjà construit (typiquement un
 * snapshot) et applique les events postérieurs. Utilisé par `contrat.getById`
 * pour éviter de rejouer toute l'histoire d'un stream long.
 *
 * Les events fournis doivent être strictement postérieurs à `state.version` —
 * c'est au caller de garantir cette cohérence (via readStream(fromVersion)).
 */
export function projetterContratDepuis(state: ContratState, events: DomainEvent[]): ContratState {
  return events.reduce(appliquerEvent, state);
}

// ---------------------------------------------------------------------------
// Projection "sinistralité par type" — usage : actuariat.
// Lit uniquement SinistreDeclare, ignore tout le reste. Cross-streams : on
// reçoit les events de TOUS les contrats à plat.
// ---------------------------------------------------------------------------

export type SinistraliteParTypeEntry = {
  typeSinistre: TypeSinistre;
  nombre: number;
  contratsImpactes: Set<string>;
};

export type SinistraliteParType = Map<TypeSinistre, SinistraliteParTypeEntry>;

export function projetterSinistraliteParType(allEvents: DomainEvent[]): SinistraliteParType {
  const acc: SinistraliteParType = new Map();
  for (const event of allEvents) {
    if (event.type !== 'SinistreDeclare') continue;
    const existing = acc.get(event.typeSinistre);
    if (existing) {
      existing.nombre += 1;
      existing.contratsImpactes.add(event.streamId);
    } else {
      acc.set(event.typeSinistre, {
        typeSinistre: event.typeSinistre,
        nombre: 1,
        contratsImpactes: new Set([event.streamId]),
      });
    }
  }
  return acc;
}

// ---------------------------------------------------------------------------
// Projection "primes encaissées par mois" — usage : comptabilité.
// Option A retenue : à chaque ContratSouscrit ou AvenantSigne, la prime de
// l'event est rattachée au mois de occurredAt. Modèle "événementiel" : 1 event
// = 1 contribution sur son mois. ContratResilie et SinistreDeclare ignorés.
// ---------------------------------------------------------------------------

export type PrimesParMois = Map<string, number>; // clé "YYYY-MM"

function moisKey(d: Date): string {
  const annee = d.getUTCFullYear();
  const mois = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `${annee}-${mois}`;
}

export function projetterPrimesParMois(allEvents: DomainEvent[]): PrimesParMois {
  const acc: PrimesParMois = new Map();
  for (const event of allEvents) {
    let prime: number | null = null;
    if (event.type === 'ContratSouscrit') prime = event.prime;
    else if (event.type === 'AvenantSigne') prime = event.nouvellePrime;
    if (prime === null) continue;

    const key = moisKey(event.occurredAt);
    acc.set(key, (acc.get(key) ?? 0) + prime);
  }
  return acc;
}

// ---------------------------------------------------------------------------
// Projection "sinistralité par secteur d'activité" — usage : actuariat.
// Replie l'ensemble des events cross-streams en un indicateur par secteur.
// Conforme à la règle d'or : aucune donnée n'est persistée, tout est recalculé
// à chaque lecture.
// ---------------------------------------------------------------------------

export type SinistraliteParSecteurEntry = {
  secteur: SecteurActivite;
  contratsActifs: number;
  contratsResilies: number;
  primeAnnuelleTotaleActive: number;
  sinistresTotal: number;
  sinistresParType: Partial<Record<TypeSinistre, number>>;
};

export type SinistraliteParSecteur = Map<SecteurActivite, SinistraliteParSecteurEntry>;

type ContratIndex = {
  secteur: SecteurActivite;
  primeActuelle: number;
  actif: boolean;
};

function ensureEntry(
  acc: SinistraliteParSecteur,
  secteur: SecteurActivite,
): SinistraliteParSecteurEntry {
  const existing = acc.get(secteur);
  if (existing) return existing;
  const entry: SinistraliteParSecteurEntry = {
    secteur,
    contratsActifs: 0,
    contratsResilies: 0,
    primeAnnuelleTotaleActive: 0,
    sinistresTotal: 0,
    sinistresParType: {},
  };
  acc.set(secteur, entry);
  return entry;
}

export function projetterSinistraliteParSecteur(allEvents: DomainEvent[]): SinistraliteParSecteur {
  const acc: SinistraliteParSecteur = new Map();
  const index = new Map<string, ContratIndex>();

  for (const event of allEvents) {
    switch (event.type) {
      case 'ContratSouscrit': {
        const secteur = event.souscripteur.secteurActivite ?? 'non_classe';
        index.set(event.streamId, {
          secteur,
          primeActuelle: event.prime,
          actif: true,
        });
        const entry = ensureEntry(acc, secteur);
        entry.contratsActifs += 1;
        entry.primeAnnuelleTotaleActive += event.prime;
        break;
      }
      case 'AvenantSigne': {
        const meta = index.get(event.streamId);
        if (!meta) continue;
        const entry = ensureEntry(acc, meta.secteur);
        entry.primeAnnuelleTotaleActive += event.nouvellePrime - meta.primeActuelle;
        meta.primeActuelle = event.nouvellePrime;
        break;
      }
      case 'SinistreDeclare': {
        const meta = index.get(event.streamId);
        if (!meta) continue;
        const entry = ensureEntry(acc, meta.secteur);
        entry.sinistresTotal += 1;
        entry.sinistresParType[event.typeSinistre] =
          (entry.sinistresParType[event.typeSinistre] ?? 0) + 1;
        break;
      }
      case 'ContratResilie': {
        const meta = index.get(event.streamId);
        if (!meta || !meta.actif) continue;
        const entry = ensureEntry(acc, meta.secteur);
        entry.contratsActifs -= 1;
        entry.contratsResilies += 1;
        entry.primeAnnuelleTotaleActive -= meta.primeActuelle;
        meta.actif = false;
        break;
      }
    }
  }
  return acc;
}
