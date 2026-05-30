import type { GarantieCode, SecteurActivite, TypeSinistre } from '@server/events/events';
import type { ContratEvent, DevisEvent } from '@server/events/events';

export const SECTEUR_LABELS: Record<SecteurActivite, string> = {
  BTP: 'BTP',
  Tech: 'Tech & Numérique',
  Sante: 'Santé',
  Services: 'Services',
  Commerce: 'Commerce',
  Industrie: 'Industrie',
  non_classe: 'Non classé',
};

/** Secteurs sélectionnables à la souscription (sans le fallback "non_classe"). */
export const SECTEUR_CODES: readonly Exclude<SecteurActivite, 'non_classe'>[] = [
  'BTP',
  'Tech',
  'Sante',
  'Services',
  'Commerce',
  'Industrie',
];

export const GARANTIE_LABELS: Record<GarantieCode, string> = {
  RC_PRO: 'Responsabilité Civile Pro',
  MULTI_PRO: 'Multirisque Pro',
  CYBER: 'Cyber',
  DECENNALE: 'Garantie Décennale',
};

export const GARANTIE_CODES: readonly GarantieCode[] = [
  'RC_PRO',
  'MULTI_PRO',
  'CYBER',
  'DECENNALE',
];

export const SINISTRE_LABELS: Record<TypeSinistre, string> = {
  degat_eaux: 'Dégât des eaux',
  incendie: 'Incendie',
  vol: 'Vol',
  cyber: 'Cyber',
  dommage_tiers: 'Dommage à un tiers',
  defaut_construction: 'Défaut de construction',
};

export const SINISTRE_CODES: readonly TypeSinistre[] = [
  'degat_eaux',
  'incendie',
  'vol',
  'cyber',
  'dommage_tiers',
  'defaut_construction',
];

export const EVENT_LABELS: Record<ContratEvent['type'], string> = {
  ContratSouscrit: 'Contrat souscrit',
  AvenantSigne: 'Avenant signé',
  SinistreDeclare: 'Sinistre déclaré',
  SinistreIndemnise: 'Sinistre indemnisé',
  ContratResilie: 'Contrat résilié',
};

export const DEVIS_EVENT_LABELS: Record<DevisEvent['type'], string> = {
  DevisCree: 'Devis créé',
  DevisRevise: 'Devis révisé',
  DevisAccepte: 'Devis accepté',
  DevisRefuse: 'Devis refusé',
};

const dateFormat = new Intl.DateTimeFormat('fr-FR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

export function formatDate(d: Date | string): string {
  return dateFormat.format(new Date(d));
}

const dayFormat = new Intl.DateTimeFormat('fr-FR', {
  day: '2-digit',
  month: 'long',
  year: 'numeric',
});

export function formatDay(d: Date | string): string {
  return dayFormat.format(new Date(d));
}

/** Date → "YYYY-MM-DD" en heure locale, pour un <input type="date">. */
export function toInputDate(d: Date | string): string {
  const date = new Date(d);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function todayInputDate(): string {
  return toInputDate(new Date());
}

/** Parse "YYYY-MM-DD" comme fin de jour local (23:59:59.999). */
export function parseInputDateEndOfDay(value: string): Date {
  const d = new Date(value);
  d.setHours(23, 59, 59, 999);
  return d;
}

const eurosFormat = new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0,
});

export function formatEuros(n: number): string {
  return eurosFormat.format(n);
}
