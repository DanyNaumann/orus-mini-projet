export type GarantieCode = 'RC_PRO' | 'MULTI_PRO' | 'CYBER' | 'DECENNALE';

export type Garantie = {
  code: GarantieCode;
  plafond: number;
  franchise: number;
};

export type TypeSinistre =
  | 'degat_eaux'
  | 'incendie'
  | 'vol'
  | 'cyber'
  | 'dommage_tiers'
  | 'defaut_construction';

export type SecteurActivite =
  | 'BTP'
  | 'Tech'
  | 'Sante'
  | 'Services'
  | 'Commerce'
  | 'Industrie'
  | 'non_classe';

export type EventMetadata = {
  /**
   * Identifiant unique de la requête côté client (UUID). Garantit l'idempotence :
   * deux appels avec le même requestId produisent au plus un event dans le stream.
   * Optionnel pour ne pas casser les events seedés / migrés sans cette métadonnée.
   */
  requestId?: string;
};

export type EventBase = {
  eventId: string;
  streamId: string; // = contratId
  version: number; // 1, 2, 3… ordre dans le stream
  occurredAt: Date;
  metadata?: EventMetadata;
};

export type ContratSouscrit = EventBase & {
  type: 'ContratSouscrit';
  souscripteur: {
    nom: string;
    siret: string;
    /** Optionnel pour compat avec les events v1 (avant ajout du secteur). */
    secteurActivite?: SecteurActivite;
  };
  garanties: Garantie[];
  prime: number;
};

export type AvenantSigne = EventBase & {
  type: 'AvenantSigne';
  avenantId: string;
  garantiesAjoutees: Garantie[];
  garantiesRetirees: GarantieCode[];
  nouvellePrime: number;
};

export type SinistreDeclare = EventBase & {
  type: 'SinistreDeclare';
  sinistreId: string;
  typeSinistre: TypeSinistre;
  description: string;
  dateSurvenance: Date;
};

export type ContratResilie = EventBase & {
  type: 'ContratResilie';
  motif: string;
};

export type SinistreIndemnise = EventBase & {
  type: 'SinistreIndemnise';
  sinistreId: string;
  montantIndemnisation: number;
};

export type ContratEvent =
  | ContratSouscrit
  | AvenantSigne
  | SinistreDeclare
  | ContratResilie
  | SinistreIndemnise;

// ---------------------------------------------------------------------------
// Devis — agrégat distinct du contrat. Son streamId = devisId.
// Un devis a un cycle de vie court : en_cours → accepte | refuse.
// ---------------------------------------------------------------------------

export type DevisCree = EventBase & {
  type: 'DevisCree';
  souscripteurPropose: {
    nom: string;
    siret: string;
    secteurActivite: SecteurActivite;
  };
  garantiesProposees: Garantie[];
  primeProposee: number;
};

export type DevisRevise = EventBase & {
  type: 'DevisRevise';
  garantiesProposees: Garantie[];
  primeProposee: number;
};

export type DevisAccepte = EventBase & {
  type: 'DevisAccepte';
};

export type DevisRefuse = EventBase & {
  type: 'DevisRefuse';
  motif: string;
};

export type DevisEvent = DevisCree | DevisRevise | DevisAccepte | DevisRefuse;

// ---------------------------------------------------------------------------
// Union de tous les events du domaine. L'event store stocke ce type, agnostique
// de l'agrégat. Chaque projection filtre ce qui la concerne (par type d'event
// ou par convention sur le premier event du stream).
// ---------------------------------------------------------------------------

export type DomainEvent = ContratEvent | DevisEvent;
