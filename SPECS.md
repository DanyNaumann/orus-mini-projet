# SPECS — Mini-système de gestion de contrats d'assurance

## Contexte

Exercice d'entretien : construire un mini-back-office d'assurance qui combine **tRPC**, **MongoDB**, **event-sourcing**, et **TanStack Router** dans une même application end-to-end.

Objectif pédagogique : manipuler les 4 briques ensemble, pas chacune isolément. Le point d'apprentissage central est l'**event-sourcing** — l'état du contrat n'est jamais stocké ; il est **projeté à la lecture** à partir d'un flux d'événements immuables.

## Scénario métier

Un client peut effectuer 4 actions sur la vie d'un contrat :

1. **Souscrire un contrat** — choix d'une ou plusieurs garanties, prime initiale, paiement.
2. **Signer un avenant** — ajouter et/ou retirer des garanties, nouvelle prime.
3. **Déclarer un sinistre** — sur un contrat actif, pour un type couvert par les garanties souscrites.
4. **Résilier un contrat** — avec motif.

## Pages front

Deux pages, routing typé via TanStack Router :

- **`/contrats`** — liste des contrats du client.
- **`/contrats/$contratId`** — détail d'un contrat avec **3 onglets** :
  - `garanties` — garanties actuellement souscrites + prime.
  - `sinistres` — sinistres déclarés avec leur statut.
  - `historique` — chronologie complète des événements du contrat.

L'onglet actif est porté par un **search param typé** (ex. `?onglet=garanties|sinistres|historique`).

## Architecture cible

```
┌─────────────────────────────────────────────┐
│  Front React (Vite + TanStack Router)       │
│  - /contrats          (liste)               │
│  - /contrats/$id      (détail + onglets)    │
└──────────────────┬──────────────────────────┘
                   │ tRPC (typé bout en bout)
┌──────────────────▼──────────────────────────┐
│  Backend tRPC                               │
│  - contrat.list                             │
│  - contrat.getById                          │
│  - contrat.souscrire    (mutation)          │
│  - contrat.signerAvenant (mutation)         │
│  - sinistre.declarer    (mutation)          │
│  + (résiliation à décider ensemble)         │
└──────────────────┬──────────────────────────┘
                   │
┌──────────────────▼──────────────────────────┐
│  Event Store (MongoDB)                      │
│  - Collection events : append-only          │
│  - Un stream par contratId                  │
│  - Index (streamId, version)                │
└─────────────────────────────────────────────┘
```

**Règle d'or** : on ne stocke jamais l'état d'un contrat. On stocke les événements. L'état est reconstruit par projection à chaque lecture (ou via une projection matérialisée — à décider).

## Événements du domaine

Quatre événements, immuables, nommés au passé :

| Événement         | Déclenché par           | Porte (entre autres)                                   |
| ----------------- | ----------------------- | ------------------------------------------------------ |
| `ContratSouscrit` | `contrat.souscrire`     | souscripteur (nom, SIRET), garanties initiales, prime  |
| `AvenantSigne`    | `contrat.signerAvenant` | garanties ajoutées, garanties retirées, nouvelle prime |
| `SinistreDeclare` | `sinistre.declarer`     | sinistreId, type, description, date de survenance      |
| `ContratResilie`  | (à exposer)             | motif de résiliation                                   |

Chaque événement porte des champs communs : `eventId`, `streamId` (= `contratId`), `version` (séquence dans le stream, 1, 2, 3…), `occurredAt`.

## Garanties

Catalogue fermé de 4 codes :

- `RC_PRO` — Responsabilité Civile Pro
- `MULTI_PRO` — Multirisque Pro (couvre dégât des eaux, incendie, vol)
- `CYBER` — Cyber-risques
- `DECENNALE` — Garantie décennale

Chaque garantie souscrite a un **plafond** et une **franchise**.

## Types de sinistres et couverture

| Type de sinistre      | Garantie requise |
| --------------------- | ---------------- |
| `degat_eaux`          | `MULTI_PRO`      |
| `incendie`            | `MULTI_PRO`      |
| `vol`                 | `MULTI_PRO`      |
| `cyber`               | `CYBER`          |
| `dommage_tiers`       | `RC_PRO`         |
| `defaut_construction` | `DECENNALE`      |

Déclarer un sinistre dont la garantie n'est pas souscrite → refus.

## Règles métier (invariants)

- Un sinistre ne peut être déclaré que sur un **contrat actif** (non résilié).
- Un avenant ne peut être signé que sur un **contrat actif**.
- Une résiliation ne peut être appliquée que sur un **contrat actif** (pas de double résiliation).
- Un avenant ne peut pas retirer une garantie non souscrite, ni ajouter une garantie déjà présente.
- Le SIRET du souscripteur fait **14 caractères**.
- La prime et le plafond sont strictement positifs ; la franchise est ≥ 0.
- La description d'un sinistre fait au moins **20 caractères**.
- Les événements d'un même stream ont des versions **strictement croissantes et contiguës** (1, 2, 3…).
- **Concurrence optimiste** : l'append d'un événement à la version N échoue si la version N existe déjà sur ce stream (index unique `(streamId, version)`).

## API tRPC (procédures)

```
contrat.list          : query    → liste des contrats projetés (actifs + résiliés)
contrat.getById       : query    → état projeté d'un contrat (404 si stream vide)
contrat.souscrire     : mutation → crée un stream, append ContratSouscrit (v1)
contrat.signerAvenant : mutation → append AvenantSigne après vérification
contrat.resilier      : mutation → append ContratResilie après vérification
sinistre.declarer     : mutation → append SinistreDeclare après vérifs de couverture
```

## Périmètre

### Inclus (obligatoire)

- Les 4 événements + projection.
- L'event store MongoDB (append-only, index `streamId+version`).
- Le router tRPC complet.
- **Le front TanStack Router avec les deux pages et les onglets typés.** ← non optionnel.
- Tests Vitest sur la projection et les invariants.
- Au moins un scénario Cucumber end-to-end (ex : souscription → avenant → sinistre → consultation).

### Hors périmètre (décisions actées)

- Authentification, multi-tenant, RBAC.
- Paiement réel (la prime est une donnée, pas un flux financier).
- **Workflow sinistre** : statut figé à `declare`. Pas de `SinistreEnCours` / `SinistreIndemnise` / `SinistreRefuse` dans cette version.
- **Versioning d'événements** : v1 uniquement, pas d'upcaster.
- **Projections matérialisées** : non. On projette **à la volée** à chaque lecture (volumes faibles, exercice d'entretien). La règle d'or « on ne stocke jamais l'état » reste intacte. À reconsidérer uniquement si `contrat.list` devient mesurablement lent.

## Contraintes techniques

- TypeScript strict.
- MongoDB local via Docker (`mongo:7`) ou Atlas free tier.
- Vite + React 18+ pour le front, Emotion pour le styling.
- Toutes les entrées tRPC validées avec Zod.
- Aucun appel direct à Mongo depuis le front ni depuis les composants — passage obligé par tRPC.

## Présentation des contrats résiliés

- `contrat.list` retourne **tous** les contrats, actifs comme résiliés.
- Le front affiche les contrats résiliés dans la liste avec un **badge "résilié"** et un style atténué (opacité réduite). L'utilisateur peut toujours consulter leur historique, mais ne peut plus déclencher d'avenant / sinistre / résiliation dessus (boutons désactivés sur la page détail).

## Critères d'acceptation

- [ ] Souscrire → avenant → sinistre → lecture du contrat retourne un état cohérent avec **3 entrées d'historique** dans l'ordre.
- [ ] L'event store contient bien 3 documents avec `version` 1, 2, 3 pour ce contrat.
- [ ] Tenter de déclarer un sinistre `cyber` sur un contrat sans `CYBER` retourne une erreur tRPC explicite.
- [ ] Tenter d'append un événement à une version déjà existante échoue (concurrence optimiste).
- [ ] Tenter un avenant ou une résiliation sur un contrat déjà résilié retourne une erreur tRPC.
- [ ] La page `/contrats` affiche la liste (actifs + résiliés avec badge), la page `/contrats/$id` affiche les 3 onglets, et le search param `?onglet=` est typé.
- [ ] Aucune mutation ne lit ni n'écrit l'état projeté — seules les écritures d'événements sont persistées.
