# Paymentsx Analytics

Production-ready scaffold for the Payment Operations Analytics platform: a Next.js 14 + NestJS + Prisma/Postgres + BullMQ/Redis monorepo with editable Analysis Lab + Data Dictionary, Groq-backed AI insights, and Docker Compose orchestration.

## Stack

- **Monorepo**: Turborepo + pnpm workspaces
- **Frontend**: Next.js 14 App Router, Tailwind CSS, shadcn-style UI on Radix, TanStack Query/Table, Recharts, next-themes
- **Backend**: NestJS 10, Prisma 5, PostgreSQL 16, BullMQ + Redis 7, Argon2 + JWT auth, Swagger
- **AI**: Groq (`llama-3.3-70b-versatile`) behind a swappable `LlmProvider` interface
- **Validation**: Zod schemas in `packages/shared`, shared between API and web

## Layout

```
apps/
  api/             NestJS backend, Prisma, BullMQ workers
  web/             Next.js 14 frontend
packages/
  shared/          Zod schemas + enums + inferred types
  tsconfig/        Shared TS configs
  eslint-config/   Shared ESLint config
infra/docker/      Dockerfiles for api + web
docker-compose.yml
```

## Ports (chosen to avoid conflicts with other local projects)

| Service        | Host port | Internal port |
| -------------- | --------- | ------------- |
| Web (Next.js)  | 3100      | 3100          |
| API (NestJS)   | 4200      | 4200          |
| Postgres       | 5532      | 5432          |
| Redis          | 6479      | 6379          |
| Adminer        | 8180      | 8080          |

Change them in `docker-compose.yml` and `.env` if any of these are also taken.

## One-command bootstrap (Docker)

> Make sure Docker Desktop is **running** first (open it from Applications). The error `Cannot connect to the Docker daemon` means it isn't started.

```bash
cp .env.example .env
docker compose up --build
# Web:     http://localhost:3100
# API:     http://localhost:4200/api/docs
# Adminer: http://localhost:8180
```

The API container runs `prisma migrate deploy` on boot. After it's up, seed the database in another terminal:

```bash
docker compose exec api npx prisma db seed
```

## Local development (pnpm)

```bash
corepack enable
pnpm install
cp .env.example .env

# Bring up just the dependencies (Postgres on 5532, Redis on 6479)
docker compose up -d postgres redis

# Terminal 1 — API on http://localhost:4200
pnpm --filter @paymentsx/shared build
pnpm --filter @paymentsx/api prisma:migrate
pnpm --filter @paymentsx/api prisma:seed
pnpm --filter @paymentsx/api dev

# Terminal 2 — Web on http://localhost:3100
pnpm --filter @paymentsx/web dev
```

## Default credentials

After seeding, log in with:

- **Email**: `SEED_ADMIN_EMAIL` (default `admin@paymentsx.local`)
- **Password**: `SEED_ADMIN_PASSWORD` (default `changeme_dev_only`)

Change these in `.env` before any non-local use.

## Editable analysis logic

This is not a hardcoded BI app. Every metric definition lives in the database:

- **Analysis Lab** (`/analysis-lab`) edits `AnalysisMethodology` + versioned `AnalysisVersion` rows. You write what the metric measures, why, how, and what to exclude — directly in the app.
- **Data Dictionary** (`/data-dictionary`) documents every column on every source, with Metabase- and gateway-specific notes.
- **Metric calculation** reads `MetricDefinition.aggregationJson` at runtime via the `MetricCalculationEngine` interface; no formulas are hardcoded in code.
- **AI insights** assemble methodology + dictionary + recent metric results into the model prompt automatically (`PromptBuilderService`).

## Roles & permissions

Seeded roles: `ADMIN`, `ANALYST`, `OPERATOR`, `VIEWER`. Permissions enforced via `@Permissions()` + `RolesGuard`:

- `analysis:write`, `dictionary:write`, `upload:create`, `dashboard:view`, `ai:run`, `admin:users`, `admin:settings`, `alerts:manage`

## Useful scripts

```bash
pnpm dev                                      # Run everything via turbo
pnpm --filter @paymentsx/api prisma:migrate   # Create dev migrations
pnpm --filter @paymentsx/api prisma:seed      # Seed sample data
pnpm test                                     # Vitest across the monorepo
pnpm lint                                     # ESLint across the monorepo
```

## API docs

Swagger is exposed at `http://localhost:4000/api/docs`.

## What's in this scaffold (Phase 1)

- Auth: register (first-user bootstrap), login, refresh, logout, me
- Modules: data sources, data dictionary, analysis lab (with versions + diff), metric definitions/results, dashboard summary, uploads (CSV + XLSX parsers behind a `FileParser` interface), AI insights (Groq-backed), jobs (6 BullMQ queues + `JobRun` audit), alerts, notifications, audit logs
- Frontend: dashboard, metric list/detail, analysis lab list/new/detail (versions + compare), data dictionary, uploads, AI insights chat, admin pages (users, jobs, settings)
- Docker Compose with Postgres, Redis, API, Web, Adminer

## What's intentionally out of scope (Phase 2+)

- Full metric formula execution engine (interface ships; implementations come next)
- Real chart wiring to live aggregated data (placeholders shown)
- Production AI prompt tuning beyond structured-output skeleton
- E2E tests, Storybook, full CI matrix
- Cloud deployment manifests beyond Docker Compose

See the original plan in `.cursor/plans/payments_analytics_scaffold_*.plan.md` for the phased roadmap.
