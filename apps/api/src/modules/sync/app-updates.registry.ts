import type { AppReleaseEntry, AppStorePlatform } from '@repo/types/sync';

export type { AppStorePlatform };
export type AppRelease = AppReleaseEntry;

export const APP_STORE_PLATFORMS: readonly AppStorePlatform[] = [
  'android',
  'ios',
] as const;

export const STORE_URLS: Record<AppStorePlatform, string> = {
  android:
    'https://play.google.com/store/apps/details?id=com.techforgelee.ikeen',
  ios: 'https://ikeen.leslychuo.me/download',
};

export const DEFAULT_STORE_URL = STORE_URLS.android;

/** Newest first. Index 0 is the current release. */
export const APP_RELEASES: readonly AppRelease[] = [
  {
    version: '2.10.0',
    build: 19,
    releasedAt: '2027-01-01',
    title: 'iKeen 2.10.0: Expo SDK 58, React Native 0.88, React 19.3 & Native Navigation Core Upgrade',
    notes: [
      'Expo SDK 58 & React Native 0.88.2 Runtime: upgraded core mobile runtime to React 19.3.0, Expo Modules v2, Reanimated 4.7, Worklets 0.13, Gesture Handler 3.3, and FlashList 2.3 for faster native calls and smoother lists',
      'Expo Router v58 Navigation Core: migrated to public expo-router/react-navigation APIs, stable expo-router/native-tabs on iOS, explicit Tabs.Screen declarations, and usePreventRemove for note editor back-guarding',
      'Android Tab Bar & Toolchain Modernization: upgraded Android builds to AGP 9 / Gradle 9.4 with compileSdk 37, and switched Android bottom tab icons to synchronous Lucide icons for instant first-frame rendering',
    ],
  },
  {
    version: '2.9.5',
    build: 18,
    releasedAt: '2026-12-31',
    title: 'iKeen 2.9.5: Scheduled Tasks, Updates Feed & Run Reader, Clarifying Questions & Faster Chat Routing',
    notes: [
      'Scheduled Tasks & Automated Briefings: schedule daily, weekly, monthly, or one-off AI tasks powered by QStash with push notifications, native edit sheets, and suggested starters',
      'Dedicated Updates Feed & Run Reader: read scheduled outputs cleanly in /scheduled/runs with native search, unread/failed filters, infinite scroll, and a distraction-free markdown reader with one-tap Follow Up',
      'Interactive Clarifying Questions: Keen AI now asks concise, structured single- and multi-select questions in a native bottom sheet before finalizing schedules or ambiguous requests',
      'Refined Agent Drawer & Chat Routing: dedicated /agent and /agent/[id] routes, Top 5 Recent Updates in the drawer with unread badges, tighter sidebar typography, and chat message timestamps',
    ],
  },
  {
    version: '2.9.0',
    build: 17,
    releasedAt: '2026-12-30',
    title: 'iKeen 2.9.0: Multimodal AI Chat (Photos, Files & Voice), Step Traces & Chat Library',
    notes: [
      'Multimodal AI Chat: attach photos, PDFs, text/CSV/Markdown files, or record inline voice messages directly in Keen AI chat with instant background upload and inline playback/preview',
      'Borderless Agent Step Traces & Deep Links: see concise collapsible reasoning steps with clickable inline links to created notes, folders, and reminders via ikeen:// deep links',
      'Smarter Agent Guardrails: Keen AI now answers questions directly and asks before creating notes autonomously, with improved rate-limit reliability and Composio caching',
      'Chat Files Tab in Media Library: browse and filter images, documents, and voice notes shared in chat alongside Notes and Generated tabs',
      'Android Photo Picker Compliance: migrated photo selection on Android 13+ to the zero-permission system Photo Picker (removed READ_MEDIA_IMAGES)',
    ],
  },
  {
    version: '2.8.9',
    build: 16,
    releasedAt: '2026-12-29',
    title: 'iKeen 2.8.9: Biometric Folder Lock, Native Headers, Editor Hardening & Polish',
    notes: [
      'Biometric Folder Lock & Zero-Leak Note Gate: unlock locked folders and notes with Face ID, Touch ID, or device biometrics with session persistence and PIN fallback',
      'Native Platform Headers: migrated workspace screens and the Note Editor to sleek native Expo headers with borderless actions and smooth back navigation',
      'Markdown Editor & Folder Persistence Fixes: eliminated paste, formatting, and undo/redo cursor glitches, added H1–H4 heading selection, and fixed folder updates sticking reliably',
      'Multi-Reminders, Share Links & Library Filters: attach multiple reminders per note, share via /share links, and filter Media Library faster with server-side summary counts',
      'UI & UX Polish: redesigned Share Target layout, transparent SVG Feedback illustration with smooth animations, OptionSheet touch-through fix, drawer overlay dismiss, and light-mode dropdown colors',
    ],
  },
  {
    version: '2.8.0',
    build: 15,
    releasedAt: '2026-12-17',
    title: 'iKeen 2.8.0: Media Library Vault, Custom Backgrounds, Lag-Free Markdown Editor & Feature Guides',
    notes: [
      'Media Library Vault: browse all note attachments and AI-generated images in dedicated Notes and Generated tabs with date sections, dynamic file-type filters, infinite scroll, video thumbnails with duration badges, and a pinch-to-zoom swipeable lightbox',
      'App & Per-Note Backgrounds: personalize your entire workspace or individual notes with 12 color presets, Subtle/Balanced/Vivid readability intensity, or custom photos — synced across devices and shown on both note cards and the editor',
      'Lag-Free Markdown Editor & Undo/Redo: rebuilt rich text editing on a native uncontrolled editor with toolbar formatting, instant responsiveness on long notes, and Undo/Redo history controls',
      'Native Dynamic Bottom Sheets: upgraded option sheets, file info drawers, and Set-as-Background actions to native dynamic-sizing sheets that fit content cleanly',
      'Feature Discovery & Guide Sheets: dismissible New badges and parallel non-blocking guide sheets introduce new capabilities without slowing down your workflow, plus on-demand guides for Keen AI and Scratchpad',
      'Sync & Navigation Polish: lightweight /sync/status pre-flight checks, faster screen transitions, morphing folder filters, and improved share/media reliability',
    ],
  },
  {
    version: '2.7.0',
    build: 14,
    releasedAt: '2026-12-12',
    title: 'iKeen 2.7.0: In-App Feedback, Redesigned Home Greeting, Custom Scratchpad Icon & Speed-Dial Polish',
    notes: [
      'In-App Feedback Modal: share quick ratings, contextual tags, and ideas from the Drawer or Profile inside a sleek native bottom sheet — works signed in or anonymously',
      'Redesigned Home Greeting: cleaner editorial typography with a time-of-day icon and clearer hierarchy above your workspace',
      'Custom Scratchpad Icon: bespoke lined-notepad SVG icon in the bottom tab bar so Scratchpad stands out at a glance',
      'Polished Quick-Create Menu: 50% dimmed full-screen overlay with right-aligned, icon-first highlighted action pills and smooth bottom-up motion',
    ],
  },
  {
    version: '2.6.1',
    build: 13,
    releasedAt: '2026-12-11',
    title: 'iKeen 2.6.1: Unified Quick-Create Menu, Voice Note Recording, Native Share Switches & OTA Updates',
    notes: [
      'Unified Quick-Create Menu: moved Note, Checklist, Audio, and Photo actions from the Home screen into the bottom "+" speed-dial alongside New Folder and AI Chat for a cleaner Home layout',
      'Instant Voice Note Recording: tapping Audio in the "+" menu now opens the native recording sheet, captures your audio clip, and creates a Voice Note directly',
      'Native Share Intent Switches: replaced React Native toggles on the Share screen with native Android switches for Create New Note and Separate Block',
      'Over-the-Air (OTA) Updates: integrated expo-updates so future JS improvements and bug fixes deliver seamlessly without waiting for full store releases',
    ],
  },
  {
    version: '2.6.0',
    build: 12,
    releasedAt: '2026-12-10',
    title: 'iKeen 2.6.0: Rich Image Notifications, Quick Actions, Modern Share UI & Forgot Password',
    notes: [
      'Rich Image Notifications: local reminders and AI push notifications now display note photos natively (Android BigPictureStyle & iOS attachments)',
      'Interval Reminder Fix: newly created interval reminders now fire reliably starting on the 1st interval with accurate fire-time previews',
      'Quick Actions & Scratchpad Shortcut: long-press the app icon for New Note, Scratchpad, Ask iKeen, or Reminders, plus a 1-tap Scratchpad button in the tab bar',
      'Modern Share Intent UI: cleaner tabless share screen powered by first-party expo-sharing with Scratchpad first, searchable notes, and a Create New Note toggle',
      'Smart Media Detection: images and audio added via the file picker or share sheet automatically display as native photos and audio',
      'Forgot Password & Modal Auth Sheets: 6-digit OTP password reset flow and native form-sheet modals for Login, Register, and Reset Password',
      'Checklist & Onboarding Polish: fixed multi-line checklist overlap on toggle, redirected onboarding straight to Home, and prevented backing into onboarding',
    ],
  },
  {
    version: '2.4.0',
    build: 11,
    releasedAt: '2026-12-03',
    title: 'iKeen 2.4.0: Note History Revert, Universal Sharing & Custom Reminders',
    notes: [
      'Note History Revert: review note and block changes in a clean diff and restore individual fields or everything at once',
      'Readable Diffs: line-by-line text changes, checklist item changes, tag pills, and media summaries instead of raw data',
      'Universal Share Target: iKeen now appears in the share sheet for images, videos, and files, including multiple items at once',
      'Reliable Repeat Sharing: sharing to iKeen several times in a row always opens the share sheet',
      'Custom Reminder Titles: name reminders your way when creating, editing, or bulk-scheduling them',
      'Realtime Sync Fix: resolved live-update token errors so changes from other devices arrive instantly',
    ],
  },
  {
    version: '2.3.0',
    build: 10,
    releasedAt: '2026-11-26',
    title: 'iKeen 2.3.0: External Share Target, Outbox Ledger Parity & Note Editor Agility',
    notes: [
      'External Share Target: receive text, web links, images, and files shared from other apps directly into iKeen notes',
      'Smart Note Ingestion: choose between creating new notes with auto-title extraction or updating existing notes with live search',
      'Custom Block Insertion: granular controls to insert shared assets as dedicated blocks or append to note bodies',
      'Sync Outbox Ledger: desktop parity with real-time status filtering, payload JSON inspector, and retry capabilities',
      'Network Resilience: outbox tasks are protected against connection drops and never marked failed from network timeouts',
      'Decoupled Note Editor: instant photo capture, audio recording, file attachments, checklist appending, and tagging in View Mode',
    ],
  },
  {
    version: '2.2.0',
    build: 9,
    releasedAt: '2026-11-22',
    title: 'iKeen 2.2.0: Distraction-Free Scratchpad & Reminders Hardening',
    notes: [
      'Cross-Platform Scratchpad: dedicated quick-capture workspace for instant ideas, draft outlines, and checklists',
      'Unified Note Editor: zero-data-loss block editing with automatic state flushing on background and navigation',
      'Reminders Hardening: dynamic overdue styling, editor footer reminder pill, and multi-tenant security isolation',
      'Cold-Start Deep Linking: tapping system reminder alerts routes directly to target notes even from cold start',
      'Desktop Timezone Parity: local calendar date input synchronization eliminating cross-timezone drift',
    ],
  },
  {
    version: '2.1.0',
    build: 8,
    releasedAt: '2026-11-15',
    title: 'iKeen 2.1.0: Note Reminders, Push Notifications & Agent Polish',
    notes: [
      'Smart Note Reminders: schedule time-based alerts and recurring reminders directly from notes and cards',
      'Server Push Notifications: real-time device notifications when the AI Agent or tools create notes and reminders',
      'Interactive Reminder Chips: 1-tap quick completion buttons and full list filtering in the new Reminders screen',
      'AI Chat Stream Fidelity: accurate tool progress states, live indicators, and schema error resilience',
      'User Privacy & Deletion: in-app account deletion compliance in profile settings',
    ],
  },
  {
    version: '2.0.1',
    build: 7,
    releasedAt: '2026-10-31',
    title: 'iKeen 2.0.1: Agent Resilience & Media Enhancements',
    notes: [
      'Tool Execution Reliability: resilient schema handling for AI agent note and folder operations',
      'Media Vault & User Gallery: authenticated media upload tracking and user asset retrieval',
      'Smoother Agent Chat: real-time streaming indicator and accurate tool completion states',
      'Sync Performance: optimized turn-boundary WebSocket invalidation and wire size budgets',
      'Checklist Polish: refined checkbox interactions, multi-line paste, and gesture ergonomics',
    ],
  },
  {
    version: '2.0.0',
    build: 6,
    releasedAt: '2026-10-30',
    title: "Welcome to iKeen 2.0: The Modular Block Workspace",
    notes: [
      'Modular Note Blocks: mix rich text, interactive checklists, and media in any order',
      'Voice Notes: record and listen to voice memos directly inside your notes',
      'Background Media Outbox: reliable photo & file uploads with offline retry',
      'Reimagined Navigation: infinite recent notes drawer and modern home shell',
      'Resilient Sync Engine: hardened offline recovery, pagination, and crash protection',
      'Block AI Tools: agent can now draft, summarize, and edit specific note blocks',
    ],
  },
  {
    version: '1.3.0',
    build: 5,
    releasedAt: '2026-10-03',
    title: "What's new in iKeen",
    notes: [
      'Smarter agent responses and context organization',
      'Ask the agent to search the web and read a page',
      'Connect Gmail and other apps from chat, then save the result as a note',
      'Richer Markdown in notes and agent replies',
      'Select several notes at once to move, pin, archive, or delete',
      'Delete your account from Profile',
    ],
  },
  {
    version: '1.2.0',
    build: 4,
    releasedAt: '2026-09-28',
    title: "What's new in iKeen",
    notes: [
      'iKeen branding, icons, and splash',
      'Clearer navigation and onboarding',
      'Search, recent searches, and note filters',
      'Haptic feedback on key actions',
      'Faster sync across devices',
      'Smarter AI agent chat',
      'Stability fixes',
    ],
  },
  {
    version: '1.1.1',
    build: 3,
    releasedAt: '2026-10-02',
    title: 'iKeen branding',
    notes: ['iKeen name, icons, splash, and notification artwork'],
  },
  {
    version: '1.0.1',
    build: 2,
    releasedAt: '2026-09-22',
    title: 'Sync and AI agent',
    notes: [
      'Sign in and sync notes across devices',
      'AI agent chat in your workspace',
      'Profile and settings',
      'Sync status and outbox',
    ],
  },
  {
    version: '1.0.0',
    build: 1,
    releasedAt: '2026-09-12',
    title: 'Welcome to iKeen',
    notes: [
      'Local-first notes on your device',
      'Folders and a full note editor',
      'Pins, tags, and offline SQLite storage',
    ],
  },
];

export function getLatestRelease(): AppRelease {
  const latest = APP_RELEASES[0];
  if (!latest) {
    throw new Error('APP_RELEASES must contain at least one release');
  }
  return latest;
}

export function getReleaseByVersion(version: string): AppRelease | undefined {
  return APP_RELEASES.find((release) => release.version === version);
}

export function getReleaseByBuild(build: number): AppRelease | undefined {
  return APP_RELEASES.find((release) => release.build === build);
}
