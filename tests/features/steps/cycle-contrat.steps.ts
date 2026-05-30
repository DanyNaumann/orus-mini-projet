import { Given, When, Then } from '@cucumber/cucumber';
import { strict as assert } from 'node:assert';
import { type ContratWorld } from '../support/world.js';
import { genRequestId } from '../../e2e/helpers/trpc.js';
import type { GarantieCode, TypeSinistre } from '@server/events/events';

type GarantieInput = { code: GarantieCode; plafond: number; franchise: number };

// ---------------------------------------------------------------------------
// Given : souscripteur + souscription
// ---------------------------------------------------------------------------

Given('un souscripteur {string}', function (this: ContratWorld, nom: string) {
  this.initSouscripteur(nom);
});

Given(
  'je souscris un contrat avec la garantie {string} plafond {int} franchise {int} pour une prime de {int}',
  async function (
    this: ContratWorld,
    code: string,
    plafond: number,
    franchise: number,
    prime: number,
  ) {
    const souscripteur = this.requireSouscripteur();
    const garanties: GarantieInput[] = [{ code: code as GarantieCode, plafond, franchise }];
    const { contratId } = await this.trpc.contrat.souscrire.mutate({
      requestId: genRequestId(),
      souscripteur,
      garanties,
      prime,
    });
    this.contratId = contratId;
  },
);

// Variante 2 garanties — Cucumber n'a pas de "varargs" naturel, on garde explicite.
Given(
  'je souscris un contrat avec la garantie {string} plafond {int} franchise {int} et la garantie {string} plafond {int} franchise {int} pour une prime de {int}',
  async function (
    this: ContratWorld,
    code1: string,
    plafond1: number,
    franchise1: number,
    code2: string,
    plafond2: number,
    franchise2: number,
    prime: number,
  ) {
    const souscripteur = this.requireSouscripteur();
    const garanties: GarantieInput[] = [
      { code: code1 as GarantieCode, plafond: plafond1, franchise: franchise1 },
      { code: code2 as GarantieCode, plafond: plafond2, franchise: franchise2 },
    ];
    const { contratId } = await this.trpc.contrat.souscrire.mutate({
      requestId: genRequestId(),
      souscripteur,
      garanties,
      prime,
    });
    this.contratId = contratId;
  },
);

// ---------------------------------------------------------------------------
// When : avenant + sinistre
// ---------------------------------------------------------------------------

When(
  'je signe un avenant qui ajoute la garantie {string} plafond {int} franchise {int} pour une nouvelle prime de {int}',
  async function (
    this: ContratWorld,
    code: string,
    plafond: number,
    franchise: number,
    nouvellePrime: number,
  ) {
    const contratId = this.requireContratId();
    const { version } = await this.trpc.contrat.getById.query({ contratId });
    await this.trpc.contrat.signerAvenant.mutate({
      requestId: genRequestId(),
      contratId,
      expectedVersion: version,
      garantiesAjoutees: [{ code: code as GarantieCode, plafond, franchise }],
      garantiesRetirees: [],
      nouvellePrime,
    });
  },
);

When(
  'je déclare un sinistre {string} avec la description {string}',
  async function (this: ContratWorld, type: string, description: string) {
    const contratId = this.requireContratId();
    try {
      const { version } = await this.trpc.contrat.getById.query({ contratId });
      await this.trpc.sinistre.declarer.mutate({
        requestId: genRequestId(),
        contratId,
        expectedVersion: version,
        typeSinistre: type as TypeSinistre,
        description,
        dateSurvenance: new Date(),
      });
      this.derniereErreur = undefined;
    } catch (err) {
      this.derniereErreur = err as Error;
    }
  },
);

// ---------------------------------------------------------------------------
// Then : assertions sur l'état projeté et l'historique
// ---------------------------------------------------------------------------

Then('le contrat a {int} garanties souscrites', async function (this: ContratWorld, n: number) {
  const contrat = await this.trpc.contrat.getById.query({ contratId: this.requireContratId() });
  assert.equal(
    contrat.garanties.length,
    n,
    `Attendu ${n} garanties, reçu ${contrat.garanties.length}.`,
  );
});

Then(
  "l'historique du contrat contient {int} événements dans l'ordre {string}",
  async function (this: ContratWorld, n: number, ordreCsv: string) {
    const events = await this.trpc.contrat.historique.query({ contratId: this.requireContratId() });
    assert.equal(events.length, n, `Attendu ${n} événements, reçu ${events.length}.`);

    const typesAttendus = ordreCsv.split(',').map((s) => s.trim());
    const typesRecus = events.map((e) => e.type);
    assert.deepEqual(typesRecus, typesAttendus);

    const versionsAttendues = Array.from({ length: n }, (_, i) => i + 1);
    const versionsRecues = events.map((e) => e.version);
    assert.deepEqual(
      versionsRecues,
      versionsAttendues,
      'Versions doivent être 1, 2, 3… contiguës.',
    );
  },
);

Then(
  'le contrat a {int} sinistre en statut {string}',
  async function (this: ContratWorld, n: number, statut: string) {
    const contrat = await this.trpc.contrat.getById.query({ contratId: this.requireContratId() });
    assert.equal(contrat.sinistres.length, n);
    assert.equal(contrat.sinistres[0]?.statut, statut);
  },
);

Then(
  'la déclaration est refusée avec un message contenant {string}',
  function (this: ContratWorld, attendu: string) {
    assert.ok(this.derniereErreur, "Une erreur tRPC était attendue, aucune n'a été levée.");
    assert.match(this.derniereErreur.message, new RegExp(attendu));
  },
);
