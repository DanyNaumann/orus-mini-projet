import { z } from 'zod';
import { router, publicProcedure } from '../init.js';
import { readAllEvents } from '../../eventStore/eventStore.js';
import {
  projetterPrimesParMois,
  projetterSinistraliteParSecteur,
  projetterSinistraliteParType,
  type SinistraliteParSecteurEntry,
} from '../../projection/projection.js';
import type { SecteurActivite, TypeSinistre } from '../../events/events.js';

export type SinistraliteParSecteurRow = SinistraliteParSecteurEntry;

export type SinistraliteParTypeRow = {
  typeSinistre: TypeSinistre;
  nombre: number;
  contratsImpactes: string[];
};

export type PrimesParMoisRow = {
  mois: string; // "YYYY-MM"
  total: number;
};

const SECTEUR_ORDER: SecteurActivite[] = [
  'BTP',
  'Tech',
  'Sante',
  'Services',
  'Commerce',
  'Industrie',
  'non_classe',
];

export const actuariatRouter = router({
  sinistraliteParSecteur: publicProcedure.query(async (): Promise<SinistraliteParSecteurRow[]> => {
    const events = await readAllEvents();
    const projection = projetterSinistraliteParSecteur(events);
    return Array.from(projection.values()).sort(
      (a, b) => SECTEUR_ORDER.indexOf(a.secteur) - SECTEUR_ORDER.indexOf(b.secteur),
    );
  }),

  sinistraliteParType: publicProcedure.query(async (): Promise<SinistraliteParTypeRow[]> => {
    const events = await readAllEvents();
    const projection = projetterSinistraliteParType(events);
    return Array.from(projection.values())
      .map((entry) => ({
        typeSinistre: entry.typeSinistre,
        nombre: entry.nombre,
        contratsImpactes: Array.from(entry.contratsImpactes).sort(),
      }))
      .sort((a, b) => b.nombre - a.nombre);
  }),

  primesParMois: publicProcedure
    .input(
      z.object({
        annee: z.number().int().min(1900).max(2999),
      }),
    )
    .query(async ({ input }): Promise<PrimesParMoisRow[]> => {
      const events = await readAllEvents();
      const projection = projetterPrimesParMois(events);
      const prefix = `${input.annee}-`;
      return Array.from(projection.entries())
        .filter(([mois]) => mois.startsWith(prefix))
        .map(([mois, total]) => ({ mois, total }))
        .sort((a, b) => a.mois.localeCompare(b.mois));
    }),
});
