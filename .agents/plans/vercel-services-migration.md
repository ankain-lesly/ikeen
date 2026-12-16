# Unified Vercel Services Migration Plan (`apps/web` + `apps/api`)

## Goal Description

Consolidate **iKeen Web** (`apps/web`, Next.js 16) and **iKeen API** (`apps/api`, NestJS + Prisma 7) into a **single Vercel project** using **Vercel Services** (the same root `vercel.json` `"services"` + `"rewrites"` pattern used in `teamboard-g9`), serving both apps from one domain with path-based routing and eliminating `NEXT_PUBLIC_API_URL` from `apps/web` via same-origin requests + Next.js dev proxy rewrites.

```mermaid
flowchart LR
  Client["Browser / Mobile / Desktop / MCP"] --> Edge["Vercel Edge (Single Project)"]
  Edge -->|"/api/v1/*"| API["apps/api (NestJS Fluid Compute)"]
  Edge -->|"/mcp & /mcp/*"| API
  Edge -->|"/.well-known/oauth-*"| API
  Edge -->|"/.well-known/assetlinks.json & apple-app-site-association"| Web["apps/web (Next.js 16)"]
  Edge -->|"/* (all other paths)"| Web
  Web -. "SSR Service Binding (API_SERVICE_URL)" .-> API
```

---

## Key Requirements, Caveats, Upgrades & Migrations

### 1. Key Requirements
- **Vercel Services (Beta, available on all plans)**: Configured via a single root `vercel.json` with `"services"` and top-level `"rewrites"`.
- **Root Directory = Repository Root (`.`)**: The new Vercel project must have **Root Directory left blank** (repo root), **Framework Preset = Other** (Vercel auto-detects per-service frameworks inside `services`), and **no global Build Command override** (build/install settings live per-service in `vercel.json`).
- **Vercel CLI >= 48.4.0** (for local testing via `vercel dev --local` and NestJS framework support).
- **Bun 1.3.6 + Prisma 7**: `apps/api` must run `prisma generate` during its service build so `src/generated/prisma/client.ts` exists before Vercel's NestJS/Node compiler bundles `src/main.ts`.
- **Unified Environment Variables**: All env vars from both old Vercel projects (`apps/web` and `apps/api`) must be present in the new unified project (minus `NEXT_PUBLIC_API_URL`, which is removed).

### 2. Caveats & Gotchas
> [!WARNING]
> **Keeping the old standalone `ikeen-api` Vercel project alive while testing**:
> - Your existing standalone API project relies on `apps/api/vercel.json` (`"builds": [...]`).
> - In Vercel Services mode, root `vercel.json` owns all services and routing. If we keep `apps/api/vercel.json` during the parallel-run phase, we must verify on the first preview deploy of the new unified project that Vercel Services ignores `apps/api/vercel.json` (it should, since Services reads only root `vercel.json`). If it conflicts, we will remove `apps/api/vercel.json` once you're ready to pause auto-deploys on the old API project.

> [!IMPORTANT]
> **`.well-known` Path Ownership (No Collision)**:
> - `apps/web` serves Android/iOS deep-link verification at `/.well-known/assetlinks.json` and `/.well-known/apple-app-site-association`.
> - `apps/api` serves MCP OAuth metadata at `/.well-known/oauth-protected-resource/mcp`.
> - Top-level `rewrites` **must** route only `/.well-known/oauth-(.*)` to `api` so mobile deep links continue reaching `web`.

> [!IMPORTANT]
> **SSR Server-Side Fetching (`fetchPublicShareServer`)**:
> - Browser requests in `apps/web` can use relative URLs (`/api/v1/...`), but Node.js `fetch()` inside Next.js Server Components (`apps/web/lib/api/shares.api.ts`) requires an **absolute URL**.
> - Solution: Declare a Vercel **Service Binding** (`API_SERVICE_URL`) from `web` → `api` in `vercel.json` (private internal call, zero public internet hop) with fallback to `LOCAL_API_URL` / `http://localhost:3001` in local dev and `NEXT_PUBLIC_SITE_URL` if unset.

- **Vercel Function Bundle Size Limit**: NestJS on Fluid Compute has a 250 MB Node.js bundle limit (5 GB with Large Functions beta enabled). `apps/api` already deploys on Vercel Node, so it fits cleanly.
- **No `NEXT_PUBLIC_API_URL` in Preview Deployments**: Every preview deployment (`https://<new-project>-git-<branch>.vercel.app`) automatically pairs its own frontend with its own backend on the same origin — zero CORS preflight issues.
- **Root `/` Health Endpoint on `apps/api`**: In the unified domain, `/` belongs to `apps/web` (landing page), not `apps/api`. If you need an API healthcheck path, `/api/v1/health` (or `/api/v1/...`) is routed to `api`.

### 3. Upgrades & Migrations Required
- **Immediate (this PR / new unified Vercel project, no custom domain yet)**:
  1. Add root `vercel.json` with `services.web`, `services.api`, service binding, and top-level `rewrites`.
  2. Remove `NEXT_PUBLIC_API_URL` from `apps/web` (`env.client.ts`, `api-client.ts`, `shares.api.ts`, MCP UI display components, and tests).
  3. Add dev-only Next.js `rewrites()` proxy in `apps/web/next.config.ts` so `bun run dev` works seamlessly with relative `/api/v1/*`, `/mcp*`, and `/.well-known/oauth-*` URLs.
  4. Update `apps/api` `API_URL` env var in the new Vercel project to match the unified project URL (used by MCP `WWW-Authenticate` `resource_metadata` header in `apps/api/src/modules/mcp/guards/mcp-auth.guard.ts`).
- **Later (when you decide to cut over your custom domain & retire `api.<domain>`)**:
  - Update `EXPO_PUBLIC_API_URL` in EAS / `apps/mobile` (`https://<main-domain>/api/v1`) and ship a mobile update/release.
  - Update `VITE_API_URL` in `apps/desktop` (`https://<main-domain>/api/v1`).
  - Update `SITE_URL`, `API_URL`, and `NEXT_PUBLIC_SITE_URL` in the new Vercel project to `https://<main-domain>`.
  - Optionally keep a temporary redirect/proxy on `api.<domain>` until older mobile/desktop installs upgrade.

---

## User Review Required

> [!IMPORTANT]
> **Manual Vercel Dashboard Steps (New Unified Project)**:
> 1. In Vercel Dashboard, click **Add New → Project** and import `ankain-lesly/ikeen`.
> 2. Leave **Root Directory** at repo root (`.`), **Framework Preset** as default, and **do not** set a custom domain.
> 3. Transfer environment variables from both existing projects into the new project:
>    - **From old API project**: `DATABASE_URL`, `JWT_SECRET`, `ABLY_API_KEY`, `AI_PROVIDER`, `OPENROUTER_API_KEY`, `AI_CHAT_MODEL`, `AI_EMBEDDING_MODEL`, `TAVILY_API_KEY`, `APP_MIN_REQUIRED_VERSION`, `MCP_ALLOWED_ORIGINS`, `MCP_ALLOW_APP_JWT`, `COMPOSIO_API_KEY`, `MEDIADOCK_URL`, `MEDIADOCK_API_KEY`, `MEDIADOCK_API_SECRET`, `IMAGE_SERVICE_URL`, `IMAGE_SERVICE_API_KEY`, `RESEND_API_KEY`, `EMAIL_FROM`, `SITE_URL`, `API_URL` (set `SITE_URL` and `API_URL` to the new project's `.vercel.app` URL for initial testing).
>    - **From old Web project**: `NEXT_PUBLIC_SITE_URL` (set to the new project's `.vercel.app` URL). **Do NOT add `NEXT_PUBLIC_API_URL`** (removed).
> 4. Keep both old projects untouched until the new unified `.vercel.app` deployment is fully verified.

---

## Proposed Changes

### 1. Root Vercel Services Configuration

#### [NEW] `vercel.json`
```json
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
  "services": {
    "web": {
      "root": "apps/web",
      "framework": "nextjs",
      "bindings": {
        "API_SERVICE_URL": {
          "service": "api"
        }
      }
    },
    "api": {
      "root": "apps/api",
      "framework": "nestjs",
      "entrypoint": "src/main.ts",
      "buildCommand": "bun run db:generate"
    }
  },
  "rewrites": [
    { "source": "/api/v1/(.*)", "destination": { "service": "api" } },
    { "source": "/mcp", "destination": { "service": "api" } },
    { "source": "/mcp/(.*)", "destination": { "service": "api" } },
    { "source": "/.well-known/oauth-(.*)", "destination": { "service": "api" } },
    { "source": "/(.*)", "destination": { "service": "web" } }
  ]
}
```

---

### 2. Web App — Remove `NEXT_PUBLIC_API_URL` & Add Dev Proxy

#### [MODIFY] `apps/web/next.config.ts`
- Add `async rewrites()` that proxies `/api/v1/:path*`, `/mcp`, `/mcp/:path*`, and `/.well-known/oauth-:path*` to `process.env.LOCAL_API_URL || "http://localhost:3001"` **only when `process.env.NODE_ENV === "development"`** (in production/Vercel, top-level `vercel.json` handles routing before Next.js).

#### [MODIFY] `apps/web/lib/env.client.ts`
- Remove `NEXT_PUBLIC_API_URL` from `envSchema` and `xenv`, keeping only `NEXT_PUBLIC_SITE_URL: z.url()`.

#### [MODIFY] `apps/web/lib/api/api-client.ts`
- Remove `baseURL: xenv.NEXT_PUBLIC_API_URL` (use `baseURL: ""` for same-origin `/api/v1/...` requests).

#### [MODIFY] `apps/web/lib/api/shares.api.ts`
- Update `fetchPublicShareServer` (SSR) to resolve the API base URL in priority order:
  1. `process.env.API_SERVICE_URL` (Vercel Services internal binding — private, zero-hop)
  2. `process.env.LOCAL_API_URL` (optional local dev override)
  3. `process.env.NODE_ENV === "development" ? "http://localhost:3001" : xenv.NEXT_PUBLIC_SITE_URL`

#### [MODIFY] MCP Endpoint Display Components in `apps/web`
Replace `${xenv.NEXT_PUBLIC_API_URL}/mcp` with `${xenv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "")}/mcp` in:
- `apps/web/app/(workspace)/dashboard/mcps/page.tsx`
- `apps/web/app/(workspace)/dashboard/page.tsx`
- `apps/web/components/dashboard/mcp-guides.tsx`
- `apps/web/components/dashboard/dashboard-header.tsx`
- `apps/web/components/dashboard/dashboard-sidebar.tsx`
- `apps/web/components/public/landing/agents-callout.tsx`

---

### 3. API & Monorepo Housekeeping

#### [KEEP] `apps/api/vercel.json` (during parallel run)
- Kept untouched for now so the old standalone API project remains functional while testing the new unified project.
- `apps/api/package.json` already has `"db:generate": "prisma generate"` and `"vercel-build": "prisma generate"`.

#### [MODIFY] `apps/web/lib/api/__tests__/shares.test.ts` & `apps/web/lib/api/__tests__/query-keys.test.ts`
- Verify tests pass with only `NEXT_PUBLIC_SITE_URL` set (no `NEXT_PUBLIC_API_URL` required).

---

## Verification Plan

### Automated Tests & Typechecks
```bash
NEXT_PUBLIC_SITE_URL=http://localhost:3000 bun --filter=@repo/web run test
bun --filter=@repo/web run check-types
bun --filter=@repo/api run check-types
bun --filter=@repo/api run test
```

### Manual Verification (After Deploying the New Unified Vercel Project)
1. **Web pages**: `GET https://<new-project>.vercel.app/` and `/app/notes` render cleanly.
2. **Same-origin API**: Login, note create/edit/pin/delete work via `https://<new-project>.vercel.app/api/v1/...` with zero CORS preflight requests.
3. **Public Share SSR**: `GET https://<new-project>.vercel.app/s/<slug>` renders server-side via `API_SERVICE_URL` service binding.
4. **MCP & `.well-known` split**:
   - `GET https://<new-project>.vercel.app/.well-known/oauth-protected-resource/mcp` → served by `api`.
   - `GET https://<new-project>.vercel.app/.well-known/assetlinks.json` → served by `web`.
   - `GET https://<new-project>.vercel.app/.well-known/apple-app-site-association` → served by `web`.
   - `POST https://<new-project>.vercel.app/mcp` → served by `api`.
5. **Local dev**: `bun run dev` proxies `/api/v1/*` and `/mcp*` from Next.js (`localhost:3000`) to NestJS (`localhost:3001`) with no `NEXT_PUBLIC_API_URL`.
