# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Specs

**The functional and product specs for this project live in [`SPECS.md`](./SPECS.md). Read it before writing or modifying any code.** It contains the business scenario, domain events, tRPC API surface, business invariants, scope decisions, and acceptance criteria. When the user asks for a feature, check it against `SPECS.md` first — if it conflicts or isn't covered, raise it before implementing.

## Stack

- **API layer**: tRPC (end-to-end typed RPC, no REST/GraphQL).
- **Database**: MongoDB.
- **Persistence pattern**: Event-sourcing — the source of truth is an append-only event log; aggregates and read models are derived from events.
- **Styling**: Emotion (CSS-in-JS). Do **not** use Tailwind in this project, even though it's the user's default elsewhere.
- **Routing**: TanStack Router (type-safe, file-based or code-based route tree).
- **Testing**:
  - Vitest — unit & integration tests.
  - Playwright — end-to-end browser tests.
  - Cucumber — BDD scenarios (`.feature` files) driving Playwright or Vitest step definitions.

## Architectural conventions implied by the stack

### Event-sourcing

- **Never mutate state directly in MongoDB.** Persist domain events to the event store; rebuild aggregates by folding events.
- Distinguish clearly between:
  - **Commands** — intent, may be rejected (validation, invariants).
  - **Events** — facts that happened, immutable, named in the past tense (`UserRegistered`, `OrderPlaced`).
  - **Read models / projections** — denormalized views built by replaying events; safe to rebuild from scratch.
- Schema changes to events require versioning (`v1`, `v2`) or upcasters, not in-place migration.
- Projections live in separate MongoDB collections from the event log and are considered disposable.

### tRPC

- Routers are the public API surface. Validate inputs with Zod schemas at the procedure boundary.
- Mutations should dispatch **commands** to the domain layer; queries should read from **projections**, not the event log.
- Keep router files thin — they translate transport ↔ domain, no business logic.

### TanStack Router

- Routes are typed. Use the generated route tree, not string paths, for navigation and links.
- Loaders/actions should call tRPC procedures, not Mongo directly.

### Emotion

- Prefer the `styled` API or the `css` prop. Avoid inline `style={{}}` for anything beyond one-off dynamic values.
- Co-locate styles with components.

### Testing layout

- **Vitest**: pure logic — aggregate folding, command handlers, projection updaters, utility functions. Should run without a database.
- **Cucumber + Playwright**: user-facing scenarios. `.feature` files describe behavior in business language; step definitions drive the app through the UI or the tRPC client.
- When fixing a bug, prefer adding the failing case as a Cucumber scenario if it's user-visible, or as a Vitest test if it's an internal invariant.

## Project-specific guidance

- Repository is currently empty — no `package.json`, no source tree, no scripts. **Do not invent commands** (e.g. `npm test`, `npm run dev`) until they exist in `package.json`. Read it first.
- When scaffolding the project, keep the layering strict: `events/` → `aggregates/` → `commands/` & `projections/` → `trpc/` → `routes/` (UI). Cross-layer shortcuts defeat the point of event-sourcing.

## Working rules (non-negotiable)

### Decision-making

- **Never take an architectural or product decision without consulting the user first.** This includes: choosing a library, picking a folder structure, deciding how to model an aggregate or event, naming public APIs, choosing between two valid approaches, scope changes, or anything that locks in a convention for the rest of the project.
- Surface trade-offs explicitly (option A vs option B, with consequences) and wait for an answer. Don't pre-decide and ask for rubber-stamp approval.
- When stuck or ambiguous, **ask** — don't guess.

### Code quality bar

- **Follow the idiomatic best practices for each tool in the stack.** Examples:
  - tRPC: Zod input validation on every procedure, `context` for auth/db, splittable routers, no business logic in routers.
  - MongoDB: indexes for every query in the hot path, no unbounded `$lookup`, projections to limit payload size, schema validators where relevant.
  - Event-sourcing: events are immutable past-tense facts, never store derived data in events, version events from day one, idempotent projection handlers.
  - TanStack Router: typed routes, loaders for data, no `useEffect` for navigation side-effects.
  - Emotion: `styled` API for reusable styles, theme via `ThemeProvider`, avoid prop-drilling style overrides.
  - Vitest / Playwright / Cucumber: arrange-act-assert, no shared mutable state between tests, deterministic seeds, real DB for integration (a test container, not mocks).
- **Write clean, scalable code by default.** Small modules, clear boundaries, explicit names, no hidden coupling. If a file grows past ~300 lines, that's a signal — flag it.
- No dead code, no commented-out blocks, no `TODO` without a ticket reference.

### Security

- **Never read `.env*` files** (`.env`, `.env.local`, `.env.production`, `.env.test`, etc.). They contain secrets.
- Never log, echo, or hardcode secrets, API keys, connection strings, or tokens.
- Inputs from the network (tRPC, webhooks) must be validated with Zod before reaching the domain layer.

### Using Claude Code itself

- **Use subagents aggressively to preserve main-context budget.** Delegate to:
  - `Explore` — codebase search, "where is X defined", finding all call sites.
  - `explore-codebase` — broader feature-realization exploration.
  - `Plan` — designing an implementation approach before coding.
  - `general-purpose` — any multi-step research that would otherwise flood the main context with file reads.
- Read the agent's summary, don't re-do its work in the main thread.
- Run independent agents **in parallel** (single message, multiple tool calls) when their work doesn't depend on each other.
- For targeted single-file lookups, use `Read`/`Grep` directly — no need to spawn an agent.

### Commits & git

- Never commit, push, or amend without explicit user confirmation.
- Commit messages in English, conventional-commit style (`feat:`, `fix:`, `refactor:`, `test:`, `chore:`).
- Don't bundle unrelated changes into one commit.

### Scope discipline

- Do exactly what's asked — nothing more.
- No drive-by refactors, no "while I'm here" cleanups, no opportunistic dependency bumps.
- If you spot something worth changing outside the task, mention it and let the user decide.
