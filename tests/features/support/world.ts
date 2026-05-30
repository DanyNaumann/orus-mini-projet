import { setWorldConstructor, World, type IWorldOptions } from '@cucumber/cucumber';
import { trpc, siretAleatoire } from '../../e2e/helpers/trpc.js';

type Souscripteur = {
  nom: string;
  siret: string;
  secteurActivite: 'BTP' | 'Tech' | 'Sante' | 'Services' | 'Commerce' | 'Industrie';
};

export class ContratWorld extends World {
  trpc = trpc;

  souscripteur?: Souscripteur;
  contratId?: string;
  derniereErreur?: Error | undefined;

  constructor(options: IWorldOptions) {
    super(options);
  }

  initSouscripteur(nom: string): void {
    this.souscripteur = {
      nom: `${nom} ${Date.now().toString(36)}`,
      siret: siretAleatoire(),
      secteurActivite: 'Services',
    };
  }

  requireSouscripteur(): Souscripteur {
    if (!this.souscripteur)
      throw new Error('Souscripteur non initialisé. Appelle "Given un souscripteur ..." d\'abord.');
    return this.souscripteur;
  }

  requireContratId(): string {
    if (!this.contratId)
      throw new Error('Contrat non souscrit. Appelle "je souscris un contrat ..." d\'abord.');
    return this.contratId;
  }
}

setWorldConstructor(ContratWorld);
