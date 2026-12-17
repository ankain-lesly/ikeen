import type { FeatureGuideContent, GuideId } from '@repo/types';

/**
 * Centralized Feature Guide Sheet registry.
 *
 * - Entries keyed by a `NewFeatureId` are presented automatically on first tap
 *   via `useFeatureSheet().triggerFeature(id, onProceed)`.
 * - Entries keyed by a `StandaloneGuideId` are presented manually via
 *   `useFeatureSheet().presentGuide(id)`.
 */
export const FEATURE_GUIDES: Partial<Record<GuideId, FeatureGuideContent>> = {
  library: {
    icon: 'images',
    title: 'Your Media Library',
    subtitle: 'All your note media and AI creations in one place.',
    points: [
      {
        icon: 'layers',
        title: 'Notes & Generated tabs',
        description:
          'Browse attachments from your notes separately from images generated with Keen AI.',
      },
      {
        icon: 'folder-open',
        title: 'All your file types',
        description:
          'Filter photos, videos, audio clips, and documents grouped cleanly by date.',
      },
      {
        icon: 'wallpaper',
        title: 'Quick actions',
        description:
          'Zoom, share, jump to the source note, or set any image as your background.',
      },
    ],
    primaryAction: { label: 'Got it' },
  },

  app_background: {
    icon: 'palette',
    title: 'App Background',
    subtitle: 'Personalize the backdrop across your workspace.',
    points: [
      {
        icon: 'sparkles',
        title: 'Curated presets & intensity',
        description:
          'Pick from color themes and tune readability with Subtle, Balanced, or Vivid levels.',
      },
      {
        icon: 'images',
        title: 'Use your own photos',
        description:
          'Choose any image from your device or Library for a custom full-screen canvas.',
      },
      {
        icon: 'layers',
        title: 'Synced everywhere',
        description:
          'Your background preference stays in sync across all your signed-in devices.',
      },
    ],
    primaryAction: { label: 'Got it' },
  },

  note_background: {
    icon: 'wallpaper',
    title: 'Per-Note Background',
    subtitle: 'Give individual notes their own look and feel.',
    points: [
      {
        icon: 'sparkles',
        title: 'Stand out visually',
        description:
          'Custom backgrounds appear on both the note card and inside the full editor.',
      },
      {
        icon: 'palette',
        title: 'Overrides app default',
        description:
          'Applies only to this note without changing the rest of your workspace.',
      },
      {
        icon: 'layers',
        title: 'Clear anytime',
        description:
          'Reset back to None whenever you want the note to inherit your app background.',
      },
    ],
    primaryAction: { label: 'Got it' },
  },

  media_set_background: {
    icon: 'wallpaper',
    title: 'Set Media as Background',
    subtitle: 'Turn any image into a workspace or note canvas.',
    points: [
      {
        icon: 'palette',
        title: 'Note or App-wide',
        description:
          'Apply the image just to the current note or across your entire app.',
      },
      {
        icon: 'sparkles',
        title: 'Readable by default',
        description:
          'Automatically balanced so your text stays sharp in both light and dark themes.',
      },
    ],
    primaryAction: { label: 'Got it' },
  },

  agent_capabilities: {
    icon: 'bot',
    title: 'What Keen AI Can Do',
    subtitle: 'Your workspace assistant for writing, search, and media.',
    points: [
      {
        icon: 'search',
        title: 'Search & reference your notes',
        description:
          'Ask questions across your workspace and get answers grounded in your own notes.',
      },
      {
        icon: 'sparkles',
        title: 'Generate images to Library',
        description:
          'Create visuals from a prompt — every generation is saved to your Generated tab.',
      },
      {
        icon: 'pen-line',
        title: 'Draft & organize faster',
        description:
          'Brainstorm outlines, summarize long notes, or turn rough ideas into structured checklists.',
      },
    ],
    primaryAction: { label: 'Got it' },
  },

  scratchpad: {
    icon: 'sticky-note',
    title: 'How Scratchpad Works',
    subtitle: 'A dedicated space for fast, frictionless capture.',
    points: [
      {
        icon: 'pen-line',
        title: 'Instant quick capture',
        description:
          'Jot down raw thoughts, links, or temporary checklists without cluttering your main feed.',
      },
      {
        icon: 'cloud-off',
        title: 'Offline-first & synced',
        description:
          'Saved locally the moment you type and automatically synced across your devices.',
      },
      {
        icon: 'layers',
        title: 'Swap or reset anytime',
        description:
          'Link any existing note as your scratchpad or reset it from the top menu.',
      },
    ],
    primaryAction: { label: 'Got it' },
  },
};
