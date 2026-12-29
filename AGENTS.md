# Monorepo Architecture & Best Practices

This repository uses **Bun** (`1.3.6`) and **Turborepo v2** (`^2.10.12`) to efficiently orchestrate a multi-platform monorepo:

- **apps/mobile**: Expo SDK 57 / React Native 0.86 / Expo Router v57 (Metro bundler)
- **apps/web**: Next.js 16.3.4 (Turbopack, React 19.2, Tailwind CSS v4)
- **apps/desktop**: Tauri v2 / React 19.2 / Vite / Tailwind CSS v4
- **apps/backend**: Node or Bun backend (Express + Prisma 6+)
- **packages/**: All reusable internal packages (`@repo/*`)

---

## 1. Task Tracking Workflow

- **`TODO.md`**: Central, in-progress requirements and problems. Keep clean by removing completed items.
- **`FEATURE-CHECKLIST.md`**: Detailed checklists per feature or bug; update as you make progress.
- **Recommended workflow:**
  1. Review and triage `TODO.md`.
  2. Implement the feature or fix.
  3. Track granular progress in `FEATURE-CHECKLIST.md`.
  4. Remove resolved tasks from `TODO.md`.

---

## 2. Internal Package Standards

- Always use canonical scope: `@repo/<package-name>` for **every** local package.
- In `package.json`, reference local dependencies as: `"@repo/<package-name>": "workspace:*"` (or just `"*"`).
- All shared code (db, UI, utils, validation, types) **must live in `packages/*`**. Never put shared logic in `apps/*`. Application packages must never be imported by others.

---

## 3. Package Archetypes

**Choose one archetype for each new package:**

### A. JIT TypeScript (Default)
  - For: `@repo/utils`, `@repo/validation`, `@repo/types`, etc.
  - No local build; consumer handles TypeScript transpilation.
  - `package.json`:
    - `"main"` & `"types"`: `./src/index.ts`
    - `"exports"`: Point to `.ts` source files.
    - Scripts: `"check-types": "tsc --noEmit"`, `"lint": "eslint ."`
    - **No `"build"` script.**

### B. Universal UI & Theme
  - For: `@repo/ui`, `@repo/theme`, `@repo/assets`
  - Peer dependencies for: `react`, `react-dom`, `react-native` (never hard dependencies).
  - Use granular `exports` (expose via `@repo/ui/button`, etc.).
  - For platform divergence, use file extensions like `.web.tsx` / `.native.tsx` or universal primitives.
  - Avoid barrel exports to maintain tree-shaking.

### C. Compiled/Heavy (e.g., DB)
  - For: `@repo/db` (Prisma client), native libraries, etc.
  - Requires build output in `dist/` before consumption.
  - Scripts must include: `"build"`, `"dev": "... --watch"`
  - Main exports: `"./dist/index.js"` and `"./dist/index.d.ts"`
  - Register build outputs in `turbo.json` (`"outputs": ["dist/**"]`).

### D. Tooling & Config
  - For: `@repo/typescript-config`, `@repo/eslint-config`, `@repo/tailwind-config`
  - Static config files only; no build step.

---

## 4. Creating a New Internal Package

1. Create `packages/<name>/src/`.
2. Add `package.json`:
   - `"name": "@repo/<name>"`
   - `"type": "module"`, `"private": true`
   - Proper `"exports"`
   - Essential scripts: at least `"check-types": "tsc --noEmit"`
   - `devDependencies`: `@repo/typescript-config: "*"` and `typescript: "^5"` (or current)
3. Add `tsconfig.json`:
   - Extend shared config: `"extends": "@repo/typescript-config/base.json"` (or `react-library.json` for UI)
   - `"include": ["src"]`, `"exclude": ["node_modules", "dist"]`
   - **Never use `compilerOptions.paths`**; leverage Node subpath imports and exports.
4. Write code in `src/`, with clear, uncircular exports.
5. Add to each consuming app’s `package.json`: `"@repo/<name>": "workspace:*"`
6. From monorepo root:
   - `bun install`
   - `bun run check-types`
   - `bun run lint`

---

## 5. Cross-Platform Safety

- **Node APIs**: Never use (`fs`, `path`, `process.env`, etc.) in shared packages meant for mobile/web.
- **Web/DOM APIs**: Never use (`window`, `document`, `localStorage`) on mobile code without safe feature checks.
- **Metro Config**: Ensure `packages/` structure is clean; watch settings in `apps/mobile/metro.config.js` shouldn’t bloat node_modules traversal.

---

## 6. Essential Commands

```bash
# Dependency management
bun install                           # Install and link all workspaces
bun add <pkg> --filter=@repo/<name>   # Add dependency to a specific package

# Turborepo scripts (from root)
bun run check-types                   # Typecheck all apps and packages
bun run lint                          # Lint all apps and packages
bun run build                         # Build everything with caching
bun run dev                           # Run all dev servers
bun run dev:web                       # Web only
bun run dev:mobile                    # Mobile only
```
> **Always run type checks and lints before marking a task complete.**

---

## 7. Strict Git & Staging Invariants

- **NEVER STAGE OR COMMIT CODE**: Never run `git add`, `git commit`, `git reset`, `git restore --staged`, or any command that modifies the git index (staging area) or commit history unless explicitly and unambiguously requested by the user.
- **PRESERVE USER STAGING STATE**: The user stages changes to track progress. Wiping, resetting, or adding files to the staging area destroys the user's change tracking and is strictly prohibited.
- All agent modifications must remain as unstaged working tree edits for the user to inspect, review, and stage themselves.

---

## 8. Release Requirements & Versioning Standards

All app and package releases must strictly follow [docs/releases/RELEASE_PROCESS.md](docs/releases/RELEASE_PROCESS.md):

- **SemVer Policy**: `MAJOR` (generational/paradigm leap or breaking changes), `MINOR` (new features/backward-compatible tools), `PATCH` (fixes, sync hardening, performance).
- **Synchronized Metadata**: When cutting a release, atomically bump:
  1. `apps/<app>/package.json` (`version`)
  2. `apps/mobile/app.json` (for mobile)
  3. `apps/api/src/modules/sync/app-updates.registry.ts` (`APP_RELEASES[0]`)
  4. `docs/APP_STORE_LISTING.md` (What's New copy)
- **Documentation Gate**: Every release requires a dedicated markdown document under `docs/releases/<app>/v<version>.md` detailing functional highlights, schema diffs, API contracts, and QA verification steps, plus an entry in `docs/releases/<app>/README.md`.
- **Pre-flight Quality Gates**: Release candidates must pass `bun run check-types`, `bun --filter=@repo/api run test`, and production bundle export (`expo export` for mobile) with 0 errors before tagging.
- **Git Tag Convention**: Follow annotated platform tagging (e.g., `git tag -a v2.0.0-mobile -m "..."`). Remember: coding agents NEVER stage, commit, or tag code directly; provide the commands for the user to run.

---

## 9. Feature Discipline & Anti-Bloat Invariants (No Speculative Features)

- **Zero Speculative Features**: Agents must **NEVER** introduce unplanned "nice-to-have" sub-features, speculative toggles, or secondary modes (e.g., unrequested pinning/docking modes, extra view switches, superfluous settings, or speculative UI animations) that are not explicitly documented in `TODO.md`, `FEATURE-CHECKLIST.md`, or requested in the user prompt.
- **Maintain Low Complexity & LoC**: Every extra line of code introduces maintenance debt, cognitive load, and potential regression vectors. Strive for the leanest, most direct implementation that satisfies requirements.
- **Avoid Over-Engineering**: If the specification or user prompt asks for a drawer, build a drawer. Do not build a hybrid dockable/floating/collapsible multi-state system unless explicitly tasked.
- **Minimal-Code & Zero-Bloat Gate (Planning & Implementation)**:
  - Plan and write **only the minimum code strictly required** to solve the target issue while adhering to existing codebase standards.
  - **No Speculative Helpers or Defensive Boilerplate**: Never write manual lookup tables (e.g. hardcoded MIME/extension maps when stored metadata or platform defaults already work), duplicate helpers that already exist in `@repo/utils` or `src/lib/`, unused `options` parameters, or redundant fallback chains unless a concrete bug requires them.
  - **Reuse First**: Always search existing `src/lib/` and `packages/*` utilities before introducing a new helper file or function.
  - **Mandatory Pre-Finish Trim**: Before reporting completion, inspect your own diff to strip unused imports, single-use wrapper functions, and dead branches.
  - **Pre-Plan Complexity & Old-Implementation Audit**: Before finalizing any bug-fix plan, always inspect `git log` / `git diff` against the last known working implementation to confirm what actually drifted. Validate whether the proposed fix solves the root cause directly or unnecessarily expands across untouched layers — never propose multi-file sync/API/schema rewrites when a localized regression is the real cause (e.g., the `folderId` reset bug initially looked like a 4-file sync/LWW/API overhaul, but checking `HEAD` proved sync/API code hadn't changed since the working version and reduced the fix to a 4-line `folderIdRef` stale-closure guard in `note-editor.tsx`).
- **Feature Triage**: If a potential enhancement or edge-case feature is identified during implementation, document it as a proposed item in `TODO.md` or present it for user approval—never implement it preemptively.

---

## 10. UI & Frontend Architecture: Component-Based Modularization & Existing Primitives

- **Design & Platform Skills Routing (`.agents/skills/`)**:
  - **Mobile UI, Gestures & Performance (`apps/mobile`)**: Load `expo-native-ui`, `react-native-skills`, and `ikeen-mobile-patterns`.
  - **Web & Desktop UI Polish (`apps/web`, `apps/desktop`)**: Load `impeccable`, `web-interface-guidelines`, and `ikeen-desktop-design` (for Desktop).
  - **Major Visual Redesigns & Reference-Benchmarked Critique (Mobile, Web, Desktop, Brand Assets)**: Load `design-loop` (cap at 2–3 rounds per piece unless requested otherwise, and enforce `AGENTS.md` §9–10 anti-bloat / UI hygiene rules in the System critic).
  - Keep project-specific invariants in `AGENTS.md` and iKeen custom skills (`ikeen-*`); never edit external skills with iKeen-specific rules.
- **Use Existing Primitives & Design Systems**:
  - **Never create UI components or primitives from scratch** when pre-installed design system libraries (e.g. **shadcn UI**, Base UI primitives, Lucide / Phosphor icons, Tailwind CSS v4, React Native core primitives) already provide them.
  - Check `components/ui/` or `@repo/ui` before writing custom modals, buttons, inputs, dropdowns, tooltips, or drawers.
- **Component Self-Encapsulation**:
  - Components must encapsulate and manage their own local UI states (e.g., a Sidebar component manages its own Sheet drawer, trigger button, and open/close state rather than leaking state management into parent layout orchestrators).
  - Parent layouts (e.g., `App.tsx`) should act as high-level orchestrators, composing domain components rather than holding scattered UI flags and low-level DOM logic.
- **State Management Standards (Zustand & Providers)**:
  - For cross-component state that needs to be accessed globally or across non-adjacent panes (e.g. sidebar toggle, search query, modal open states), use **Zustand stores** (`src/stores/` or `src/hooks/use-<domain>.ts`) rather than ad-hoc prop-drilling or giant monolithic React Context trees.
  - When React Context is appropriate (e.g. scoping theme, local forms, or library configurations), keep providers small, focused, and close to their consuming tree.
- **Clean UI Hygiene & Anti-Clutter Invariants**:
  - **Zero "Garbage Badges"**: Never pollute primary layouts, headers, or cards with framework/engine trivia (`v2`, `SQLite indexed`, `Tauri IPC Active`), fake sync pills, or loud status chips.
  - **Single-Responsibility Focus**: Every component must be dedicated solely to its target user feature (e.g., the editor canvas is strictly for writing and previewing notes; developer diagnostics belong in dedicated Settings modals or debug logs).
  - **Typography Over Chrome**: Prefer subtle muted typography, font weights, and spacing over nested borders, boxes, and badge chips.
  - **Production UI Invariants (No Internal Diagnostics or Fake Toggles)**:
    - **Zero Internal Diagnostics in User Settings**: Settings and preferences must exclusively expose meaningful user-facing choices (e.g., launch at startup, start minimized, theme, app updates). Never disclose backend/engine internals (e.g., SQLite database filenames, ORM names like Drizzle/Prisma, IPC bridges, WebView2 runtime trivia) or developer status badges (`v2.0`, `IPC Connected`).
    - **Zero Dummy / Unwired Toggles**: Every switch, toggle, or control must bind to real, persistent state and perform a tangible user action. Never render placeholder controls with static `defaultChecked` or no-op handlers.
    - **No Duplicated Informational Surfaces**: Never duplicate full lists or cheatsheets (such as keyboard shortcuts) across multiple dialogs when dedicated modal surfaces already exist.
- **Mobile Native Header & Root Stack Routing Invariant (`apps/mobile`)**:
  - **Always use native Expo Router `<Stack.Screen>` headers** for every new mobile screen — **never** build manual JS header bars (`pt-safe` + custom back button). See [docs/architecture/MOBILE_NATIVE_HEADERS_AND_ROUTING.md](docs/architecture/MOBILE_NATIVE_HEADERS_AND_ROUTING.md).
  - **Transparent Header Platform Split**: On `headerTransparent: true` screens, render right actions via `<Stack.Toolbar placement="right" tintColor={colors.text}>` (SF Symbols) on **iOS** and `headerRight` with borderless Lucide `<Pressable className="p-2 rounded-full active:opacity-60" hitSlop={6}>` buttons on **Android**, offsetting content with `useHeaderHeight()` from `"expo-router/build/react-navigation/elements"`.
  - **Root `<Stack>` Placement**: Keep `(drawer)/` wrapping **only** `(tabs)/`. Place all pushed workspace screens, detail views, and formSheets directly under `apps/mobile/src/app/` on the root `<Stack>` so hardware/swipe back navigation remains predictable.
- **Mobile Full-Screen Background Invariant (`apps/mobile`)**:
  - **NEVER make the root `<Stack>` or `MyTheme.colors.background` `"transparent"`**: Transparent `ScreenStack` screens cause Android GPU overdraw and visual bleed-through during push/pop transitions.
  - Keep `MyTheme.colors.background = colors.background` (opaque) on root Stack screens.
  - Render `<AppBackgroundSurface />` (opaque `colors.background` base + GPU-cached `expo-image` `<BackgroundCanvas />`) **per layout / pushed Stack screen**:
    - Once in `(drawer)/(tabs)/_layout.tsx` behind `<AppTabs />` (tab screens keep transparent root views and `Tabs` `sceneStyle: { backgroundColor: "transparent" }` so tab switches share a single stationary background).
    - Once inside each pushed Stack workspace screen (`NoteEditor`, `library.tsx`, `search.tsx`, `reminders.tsx`, `scratchpad.tsx`, `agent/index.tsx`, `folders/[id].tsx`, `notes/trash.tsx`, `notes/[id]/history*`).
  - Only **Auth modals (`(auth)/*`)**, **Onboarding (`index.tsx`)**, **OS share receiver (`expo-sharing.tsx`)**, **Feedback (`feedback.tsx`)**, **Public shared note (`s/[slug].tsx`)**, **Drawer panels**, **BottomSheets / Modals**, and **Full-screen Media Lightboxes (`bg-black`)** render plain opaque surfaces without `<AppBackgroundSurface />`.
  - Per-note backgrounds (`note.settings.background`) are rendered full-screen via `<AppBackgroundSurface override={noteBackgroundOverride} />` in `NoteEditor` and full-bleed inside `NoteCard` (`overflow-hidden`).
- **Feature Discovery Badges & Feature Guide Sheet (`@repo/types`, `apps/mobile`)**:
  - **Shared Registry**: All feature discovery IDs (`NewFeatureId`) and guide types (`FeatureGuideContent`, `StandaloneGuideId`, `GuideId`) live in `packages/types/src/settings.ts`. Persisted seen state lives in `useFeatureDiscoveryStore` (`AsyncStorage` on Mobile, `localStorage` on Web/Desktop).
  - **Visual-Only `<NewBadge />`**: Always render `<NewBadge featureId="..." />` (or `compact` dot for tight icon buttons) as a non-interactive indicator so it never creates nested touch-target conflicts.
  - **Hook-Driven Presentation (`useFeatureSheet()`)**:
    - Use `triggerFeature(featureId)` alongside the primary action in badged press handlers (call the primary action directly in the handler, never pass it into the store). `triggerFeature` marks the feature seen immediately and, when unseen *and* registered in `FEATURE_GUIDES` (`apps/mobile/src/lib/settings/feature-guides.ts`), overlays `<FeatureSheetHost />` (mounted once in `apps/mobile/src/app/_layout.tsx`, plus `<FeatureSheetHost isModalHost />` inside full-screen `<Modal>`s) on top with a unified `Got it` dismiss CTA.
    - Use `presentGuide(idOrContent, callbacks?)` to manually present an explainer sheet from any info icon, menu item, or custom UI flow (either a registered `GuideId` or inline `FeatureGuideContent`).
  - **Layout Hygiene**: Keep every guide sheet to the borderless 4-part anatomy (centered icon + bold title + optional 1-line subtitle → 2–4 left-icon + bold title + muted description rows → full-width primary pill button + optional secondary button) inside native `OptionSheet`.
- **Modular Directory Organization**:
  - Organize app code into clean, domain-driven directories:
    ```
    src/
    ├── components/
    │   ├── layout/       # App-level layout shells (Sidebar, TopBar, Header)
    │   ├── <domain>/     # Domain-specific components (notes, editor, folders)
    │   ├── modals/       # Dialogs, command palettes, settings sheets
    │   └── ui/           # Pre-built design system primitives (shadcn / Base UI)
    ├── hooks/            # Custom hooks and zustand stores
    ├── stores/           # Dedicated domain stores (when separated from hooks)
    └── lib/              # Shared utilities and helpers
    ```

---

# CLAUDE.md Overview

- **Structure**: See above; `apps/*`, `packages/*`, `plans/`
- **Development**: Use only permitted APIs in universal packages; enforce all package and archetype guidelines.
- **Tracking**: Use `TODO.md` for active items, `FEATURE-CHECKLIST.md` for checklists.
- **PRs/Commits by Claude**: Must follow repository’s attribution rules.
- **Architecture**:
  - Mobile component sources: `apps/mobile/src/components/notes/`
  - Changes to DB schema require updates in both Drizzle (mobile) and Prisma (backend).
  - For major features, consult relevant specifications in `plans/` before coding.
