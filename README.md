# Orus — Mini back-office d'assurance (event-sourcing)

> Exercice technique d'entretien. L'objectif : construire un mini back-office d'assurance end-to-end en combinant **tRPC**, **MongoDB**, **event-sourcing** et **TanStack Router** dans une même application.
>
> Le point d'apprentissage central est l'**event-sourcing** : l'état d'un contrat n'est **jamais** stocké, il est **projeté à la lecture** à partir d'un flux d'événements immuables.

Les spécifications fonctionnelles complètes vivent dans [`SPECS.md`](./SPECS.md).

---

## Scénario métier

Un courtier gère le cycle de vie de contrats d'assurance professionnelle. Quatre actions structurent ce cycle :

1. **Souscription** d'un contrat (souscripteur, garanties, prime).
2. **Avenant** — ajout / retrait de garanties, nouvelle prime.
3. **Déclaration de sinistre** sur un contrat actif, pour un type couvert.
4. **Résiliation** avec motif.

Catalogue fermé de 4 garanties (`RC_PRO`, `MULTI_PRO`, `CYBER`, `DECENNALE`) et 6 types de sinistre, chacun rattaché à une garantie requise.

En bonus du périmètre initial : un agrégat **Devis** (cycle `créé → révisé → accepté|refusé`), une vue **actuariat** (sinistralité par type, primes encaissées par mois) et l'**indemnisation** de sinistres.

---

## Stack

| Couche      | Choix                                                              |
| ----------- | ------------------------------------------------------------------ |
| Front       | React 19, Vite, **TanStack Router** (routes typées, search params) |
| Data client | TanStack Query + **tRPC** (typage bout en bout)                    |
| Styling     | **Emotion** (`styled` + thème)                                     |
| API         | **tRPC** sur Fastify, validation Zod à chaque procédure            |
| Persistance | **MongoDB** — event store append-only                              |
| Tests       | **Vitest** (unitaire), **Playwright** (E2E), **Cucumber** (BDD)    |
| Langage     | TypeScript strict, monorepo simple `src/server` + `src/client`     |

---

## Architecture

```
┌─────────────────────────────────────────────┐
│  Front React (Vite + TanStack Router)       │
│  /contrats, /contrats/$id, /devis, /...     │
└──────────────────┬──────────────────────────┘
                   │ tRPC (typé bout en bout)
┌──────────────────▼──────────────────────────┐
│  Backend Fastify + tRPC                     │
│  Commands ─► append events                  │
│  Queries  ─► replay → projection            │
└──────────────────┬──────────────────────────┘
                   │
┌──────────────────▼──────────────────────────┐
│  Event Store (MongoDB)                      │
│  Collection events, append-only             │
│  Index unique (streamId, version)           │
│  Index unique partiel sur requestId         │
└─────────────────────────────────────────────┘
```

### Règle d'or

L'état d'un contrat **n'est jamais stocké**. Il est reconstruit en repliant les events du stream à chaque lecture. Une couche de **snapshots** (optionnelle) accélère les longs streams sans changer la sémantique.

### Garanties techniques côté event store

- **Concurrence optimiste** — index unique `(streamId, version)`. Tenter d'écrire la version `N` deux fois échoue.
- **Idempotence des mutations** — index unique partiel sur `metadata.requestId`. Le client envoie un UUID par mutation ; un rejeu réseau ne produit jamais deux events.
- **Streams mono-agrégat** — un stream porte exclusivement un agrégat (contrat ou devis), garanti par convention sur le premier event.

---

## Modèle d'events

```
ContratSouscrit   ─┐
AvenantSigne       │  Stream "contrat"
SinistreDeclare    │
SinistreIndemnise  │
ContratResilie    ─┘

DevisCree          ─┐
DevisRevise         │  Stream "devis"
DevisAccepte        │
DevisRefuse        ─┘
```

Chaque event porte `eventId`, `streamId`, `version`, `occurredAt` et une `metadata.requestId` optionnelle.

Trois projections cohabitent :

- `projetterContrat(events)` — état d'un contrat (utilisée par `contrat.getById`).
- `projetterSinistraliteParType(allEvents)` — agrégat cross-streams pour l'actuariat.
- `projetterPrimesParMois(allEvents)` — primes encaissées, vue comptable.

Une projection ne lit **jamais** un état stocké : elle relit les events.

---

## Pages

| Route                  | Rôle                                                                                 |
| ---------------------- | ------------------------------------------------------------------------------------ |
| `/`                    | Page d'accueil                                                                       |
| `/contrats`            | Liste des contrats (actifs + résiliés avec badge atténué)                            |
| `/contrats/$id`        | Détail d'un contrat — 3 onglets typés via `?onglet=garanties\|sinistres\|historique` |
| `/devis`, `/devis/$id` | Gestion des devis                                                                    |
| `/actuariat`           | Sinistralité par type + primes encaissées par mois                                   |

Le search param d'onglet est validé par Zod côté router — pas de chaîne libre dans l'URL.

---

## Tests

| Type     | Outil      | Couvre                                                             |
| -------- | ---------- | ------------------------------------------------------------------ |
| Unitaire | Vitest     | Projections, invariants, idempotence, concurrence, snapshots       |
| BDD      | Cucumber   | `tests/features/*.feature` — cycle complet d'un contrat            |
| E2E      | Playwright | Parcours utilisateur dans le navigateur (routing, refus sinistre…) |

Quelques scénarios représentatifs :

- Souscription → avenant → sinistre → consultation : 3 entrées d'historique dans l'ordre, versions `1, 2, 3` dans l'event store.
- Déclarer un sinistre `cyber` sur un contrat sans `CYBER` → erreur tRPC explicite.
- Append concurrent sur la même version → rejeté.
- Avenant ou résiliation sur un contrat déjà résilié → rejeté.

---

## Lancer le projet

### Prérequis

- Node ≥ 22 (`.nvmrc` fourni)
- pnpm
- MongoDB Community 7 installé via Homebrew (`brew install mongodb-community@7.0`). Les scripts `pnpm mongo:up` / `pnpm mongo:down` / `pnpm mongo:status` pilotent le service brew.

### Setup

```bash
pnpm install
cp .env.example .env       # PORT, HOST, MONGO_URL, MONGO_DB, CORS_ORIGIN
pnpm mongo:up              # démarre MongoDB local
pnpm dev                   # front + back en parallèle
```

Le front est servi par Vite, l'API tRPC par Fastify. Les deux processus tournent sous `concurrently`.

Variables d'env supplémentaires utilisées en test :

| Variable             | Défaut                         | Utilisée par                                 |
| -------------------- | ------------------------------ | -------------------------------------------- |
| `E2E_BACKEND_URL`    | `http://localhost:3000`        | Helpers Playwright qui tapent tRPC en direct |
| `E2E_BACKEND_HEALTH` | `http://localhost:3000/health` | Wait du backend dans `global-setup`          |
| `E2E_BASE_URL`       | `http://localhost:5173`        | Wait du front et `baseURL` Playwright        |

### Scripts utiles

```bash
pnpm dev                       # dev front + back
pnpm build                     # build serveur + client
pnpm typecheck                 # tsc strict, server + client
pnpm test                      # Vitest run
pnpm test:watch                # Vitest watch
pnpm test:e2e                  # Playwright
pnpm test:bdd                  # Cucumber
pnpm snapshots:invalidate      # invalide les snapshots de projection
```

---

## Structure du code

```
src/
├── server/
│   ├── events/           # types d'events du domaine (union discriminée)
│   ├── eventStore/       # append, read, index Mongo, snapshots
│   ├── projection/       # replay events → état (contrat, devis, actuariat)
│   ├── readModels/       # vues spécifiques (sinistralité…)
│   ├── snapshots/        # cache de projection pour les streams longs
│   └── trpc/
│       ├── init.ts       # contexte tRPC, helpers
│       ├── router.ts     # composition des sous-routers
│       └── routers/      # contrat, sinistre, devis, actuariat
└── client/
    ├── routes/           # arbre TanStack Router
    ├── features/         # dialogs métier (souscrire, avenant, sinistre, devis)
    ├── components/       # UI primitives (Dialog, ui kit)
    ├── lib/              # client tRPC, queryClient, labels, requestId
    └── styles/           # thème Emotion

tests/
├── unit/                 # Vitest
├── features/             # Cucumber (.feature + steps)
└── e2e/                  # Playwright
```

Layering volontairement strict : `events → projection → trpc → routes`. Pas de raccourci cross-couche depuis les composants vers Mongo.

---

## Décisions de conception remarquables

- **Projection à la volée plutôt que matérialisée** — volumes faibles, la règle d'or reste intacte. Snapshots ajoutés pour `getById` sur les streams longs uniquement.
- **Time-travel via `asOf`** — `contrat.getById({ contratId, asOf })` filtre les events sur `occurredAt ≤ asOf` et reprojette : on lit l'état du contrat à n'importe quelle date passée. C'est l'illustration directe de la valeur de l'event-sourcing — impossible avec un modèle CRUD.
- **`requestId` côté client + index unique partiel** — l'idempotence est une garantie de l'event store, pas une politesse du UI.
- **Concurrence optimiste exposée jusqu'au front** — la projection retourne sa `version`, que le client renvoie comme `expectedVersion` sur la mutation suivante.
- **Un stream = un agrégat** — contrat et devis vivent dans des streams distincts, jamais entrelacés.
- **Search params typés** — l'onglet actif de la page détail est porté par l'URL et validé par Zod.

---

## Hors périmètre (assumé)

- Authentification, multi-tenant, RBAC.
- Paiement réel (la prime est une donnée, pas un flux).
- Workflow sinistre étendu — statut figé à `declare` / `indemnise`.
- Versioning d'events (`v1` uniquement, pas d'upcaster).
# orus-mini-projet
