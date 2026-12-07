# NaFFS Digital Platform

Monorepo for the National Fellowship of Foursquare Students (NaFFS) web platform, modular REST API, and offline-first event check-in PWA.

## Workspace Layout

- `apps/web` — Next.js App Router frontend (public pages, `(admin)` console, and `/admin/check-in` standalone PWA)
- `apps/api` — Modular Express 5 + Mongoose REST API
- `packages/shared` — Shared Zod schemas, RBAC permission keys, CMS block unions, and Ed25519 QR token helpers
- `build-plan.md` — Active v2 architecture and 16-week phased delivery plan

## Local Setup

1. Install dependencies:
   ```bash
   pnpm install
   ```
2. Generate local Ed25519 QR signing keys:
   ```bash
   pnpm codegen:keys
   ```
3. Copy environment templates and fill in local values:
   - `apps/api/.env.example` -> `apps/api/.env`
   - `apps/web/.env.example` -> `apps/web/.env.local`
4. Run verification scripts:
   ```bash
   pnpm typecheck
   pnpm lint
   pnpm test
   pnpm build
   ```
5. Start development servers:
   ```bash
   pnpm dev
   ```
