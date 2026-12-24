# iKeen Feature & Platform Specifications (`docs/features/`)

Production-ready architecture, migration, and UX specifications validated against the iKeen monorepo (`apps/mobile`, `apps/api`, `apps/desktop`, `apps/web`, `packages/*`).

| Document | Scope | Summary |
| --- | --- | --- |
| [Expo SDK 58 Migration Guide](./expo-sdk-58-migration.md) | `apps/mobile` | Upgrade analysis & runbook from Expo SDK 57 (RN 0.86) to **Expo SDK 58** (RN 0.88, React 19.3, iOS 27 `SceneDelegate`, AGP 9, R8), exact repo hotspot audit, QA matrix, and SDK 59 SwiftPM readiness. |
| [iKeen Agent Orchestra](./agent-orchestra.md) | `apps/api`, `apps/mobile`, `apps/desktop`, `packages/types` | Multi-persona agent system: user-created & trained agents (5-layer grounding pipeline), 6 seeded persona examples, custom chat header dropdown, inline `@handle` mention autocomplete, Agent Studio, and chat UI/UX upgrades. |
| [Scheduled Tasks & Automated Jobs](./scheduled-tasks-and-jobs.md) | `apps/api`, `apps/mobile`, `apps/desktop`, External Runners | Serverless-safe scheduling architecture (Trigger.dev v4 + Upstash QStash evaluation), Prisma `ScheduledJob`/`JobRun` schema, triggers, workflows, governance guardrails, starter templates, and Automations UI/UX. |
