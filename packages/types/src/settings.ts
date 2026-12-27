export type BackgroundType = 'none' | 'preset' | 'color' | 'image';

/**
 * Stored in:
 * - UserSettings.background (app-wide default)
 * - Note.settings.background (per-note override)
 */
export interface BackgroundSettings {
  type: BackgroundType;
  /** Preset ID ('paper-warm'), hex color ('#1e1c17'), or remote HTTPS URL when type === 'image' */
  value?: string | null;
  /** Local sandboxed URI on Mobile/Desktop — NEVER sent over sync/push */
  localUri?: string | null;
  /** Readability intensity / opacity (0.15 – 0.95, default 0.55) */
  opacity?: number;
}

export interface UserSettings {
  background?: BackgroundSettings | null;
}

export interface NoteSettings {
  background?: BackgroundSettings | null;
}

export interface UserSettingsRecord {
  id: string;
  userId: string;
  background?: BackgroundSettings | null;
  createdAt: string;
  updatedAt: string;
}

export interface UserSettingsSyncPayload {
  mutationId: string;
  background?: BackgroundSettings | null;
  updatedAt: string;
}

export interface BackgroundPreset {
  id: string;
  label: string;
  /** Vivid full-opacity preview swatch color for circular picker chips */
  swatchColor: string;
  lightCss: string;
  darkCss: string;
  lightColors: readonly [string, string];
  darkColors: readonly [string, string];
}

export const BACKGROUND_OPACITY_LEVELS: readonly { label: string; value: number }[] = [
  { label: 'Subtle', value: 0.3 },
  { label: 'Balanced', value: 0.55 },
  { label: 'Vivid', value: 0.8 },
  { label: 'Tight', value: 1 },
] as const;

export const BACKGROUND_PRESETS: readonly BackgroundPreset[] = [
  {
    id: 'paper-warm',
    label: 'Warm Paper',
    swatchColor: '#e8c99b',
    lightCss: 'linear-gradient(135deg, #fdfaf3 0%, #f5ebd6 100%)',
    darkCss: 'linear-gradient(135deg, #2d271e 0%, #1f1b14 100%)',
    lightColors: ['#fdfaf3', '#f5ebd6'],
    darkColors: ['#2d271e', '#1f1b14'],
  },
  {
    id: 'slate-mist',
    label: 'Slate Mist',
    swatchColor: '#6b9be8',
    lightCss: 'linear-gradient(135deg, #eef4fc 0%, #dbe7f7 100%)',
    darkCss: 'linear-gradient(135deg, #1d283b 0%, #131b29 100%)',
    lightColors: ['#eef4fc', '#dbe7f7'],
    darkColors: ['#1d283b', '#131b29'],
  },
  {
    id: 'forest-dusk',
    label: 'Forest Dusk',
    swatchColor: '#3ea374',
    lightCss: 'linear-gradient(135deg, #ebf6ef 0%, #d5ebdd 100%)',
    darkCss: 'linear-gradient(135deg, #173025 0%, #10221a 100%)',
    lightColors: ['#ebf6ef', '#d5ebdd'],
    darkColors: ['#173025', '#10221a'],
  },
  {
    id: 'rose-quartz',
    label: 'Soft Clay',
    swatchColor: '#d97b84',
    lightCss: 'linear-gradient(135deg, #fdf0ed 0%, #f7dcd5 100%)',
    darkCss: 'linear-gradient(135deg, #362023 0%, #261618 100%)',
    lightColors: ['#fdf0ed', '#f7dcd5'],
    darkColors: ['#362023', '#261618'],
  },
  {
    id: 'midnight-ink',
    label: 'Midnight Ink',
    swatchColor: '#6366f1',
    lightCss: 'linear-gradient(135deg, #eceffa 0%, #d8dff5 100%)',
    darkCss: 'linear-gradient(135deg, #1d2140 0%, #13162b 100%)',
    lightColors: ['#eceffa', '#d8dff5'],
    darkColors: ['#1d2140', '#13162b'],
  },
  {
    id: 'ocean-breeze',
    label: 'Ocean Breeze',
    swatchColor: '#22b8cf',
    lightCss: 'linear-gradient(135deg, #eaf8fa 0%, #d0eff4 100%)',
    darkCss: 'linear-gradient(135deg, #142f38 0%, #0d2128 100%)',
    lightColors: ['#eaf8fa', '#d0eff4'],
    darkColors: ['#142f38', '#0d2128'],
  },
  {
    id: 'lavender-haze',
    label: 'Lavender Haze',
    swatchColor: '#9b72f2',
    lightCss: 'linear-gradient(135deg, #f4effd 0%, #e4d8fa 100%)',
    darkCss: 'linear-gradient(135deg, #2a2040 0%, #1d152e 100%)',
    lightColors: ['#f4effd', '#e4d8fa'],
    darkColors: ['#2a2040', '#1d152e'],
  },
  {
    id: 'amber-glow',
    label: 'Amber Glow',
    swatchColor: '#f59e0b',
    lightCss: 'linear-gradient(135deg, #fef6e7 0%, #fce7c2 100%)',
    darkCss: 'linear-gradient(135deg, #382a16 0%, #261c0e 100%)',
    lightColors: ['#fef6e7', '#fce7c2'],
    darkColors: ['#382a16', '#261c0e'],
  },
  {
    id: 'sage-leaf',
    label: 'Sage Leaf',
    swatchColor: '#7cb342',
    lightCss: 'linear-gradient(135deg, #f2f7ec 0%, #e0edd2 100%)',
    darkCss: 'linear-gradient(135deg, #21301c 0%, #172213 100%)',
    lightColors: ['#f2f7ec', '#e0edd2'],
    darkColors: ['#21301c', '#172213'],
  },
  {
    id: 'sunset-coral',
    label: 'Sunset Coral',
    swatchColor: '#f07152',
    lightCss: 'linear-gradient(135deg, #fff1ec 0%, #ffdcd0 100%)',
    darkCss: 'linear-gradient(135deg, #3b221b 0%, #291712 100%)',
    lightColors: ['#fff1ec', '#ffdcd0'],
    darkColors: ['#3b221b', '#291712'],
  },
  {
    id: 'arctic-frost',
    label: 'Arctic Frost',
    swatchColor: '#64b5d6',
    lightCss: 'linear-gradient(135deg, #f1f6f9 0%, #dfebf2 100%)',
    darkCss: 'linear-gradient(135deg, #1b2a33 0%, #121d24 100%)',
    lightColors: ['#f1f6f9', '#dfebf2'],
    darkColors: ['#1b2a33', '#121d24'],
  },
  {
    id: 'plum-velvet',
    label: 'Plum Velvet',
    swatchColor: '#c761a8',
    lightCss: 'linear-gradient(135deg, #faf0f7 0%, #f0daea 100%)',
    darkCss: 'linear-gradient(135deg, #341d2f 0%, #241320 100%)',
    lightColors: ['#faf0f7', '#f0daea'],
    darkColors: ['#341d2f', '#241320'],
  },
] as const;

export function getBackgroundPreset(id?: string | null): BackgroundPreset | null {
  if (!id) return null;
  return BACKGROUND_PRESETS.find((p) => p.id === id) ?? null;
}

export function resolveEffectiveBackground(
  noteSettings?: NoteSettings | null,
  userSettings?: UserSettings | null,
): BackgroundSettings | null {
  if (noteSettings?.background !== undefined && noteSettings.background !== null) {
    return noteSettings.background.type === 'none' ? null : noteSettings.background;
  }
  if (userSettings?.background && userSettings.background.type !== 'none') {
    return userSettings.background;
  }
  return null;
}

/**
 * Strips localUri before sync/REST push.
 * Returns undefined when type === 'image' has no remote HTTPS value yet (upload pending).
 */
export function stripLocalBackground(
  bg?: BackgroundSettings | null,
): BackgroundSettings | null | undefined {
  if (bg === undefined || bg === null) return bg;
  if (bg.type === 'image' && !(bg.value && /^https?:\/\//i.test(bg.value))) {
    return undefined;
  }
  const { localUri: _stripped, ...rest } = bg;
  return rest;
}

export type NewFeatureId =
  | 'library'
  | 'scratchpad'
  | 'app_background'
  | 'note_background'
  | 'media_set_background'
  | 'timeline'
  | 'media_open_note'
  | 'feedback'
  | 'recycle_bin';

export type FeatureGuideIcon =
  | 'images'
  | 'sparkles'
  | 'palette'
  | 'wallpaper'
  | 'folder-open'
  | 'sticky-note'
  | 'bot'
  | 'search'
  | 'pen-line'
  | 'cloud-off'
  | 'shield-check'
  | 'layers'
  | 'info'
  | 'calendar';

export interface FeatureGuidePoint {
  icon: FeatureGuideIcon;
  title: string;
  description: string;
}

export interface FeatureGuideAction {
  label: string;
  /** Optional external URL opened when tapped (secondary action) */
  url?: string;
}

export interface FeatureSheetCallbacks {
  onPrimary?: () => void;
  onSecondary?: () => void;
}

export interface FeatureGuideContent {
  icon: FeatureGuideIcon;
  title: string;
  subtitle?: string;
  points: readonly FeatureGuidePoint[];
  primaryAction?: FeatureGuideAction;
  secondaryAction?: FeatureGuideAction;
}

/** Standalone (non-badge) guides presented manually via presentGuide(id) */
export type StandaloneGuideId =
  | 'agent_capabilities'
  | 'folder_locking'
  | 'public_sharing';

export type GuideId = NewFeatureId | StandaloneGuideId;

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

  timeline: {
    icon: 'calendar',
    title: 'Timeline Tracking',
    subtitle: 'View your effort level across the month',
    points: [
      {
        icon: 'layers',
        title: 'Monthly activity',
        description:
          'See which days you added notes, media, or other activity.',
      },
      {
        icon: 'calendar',
        title: 'Effort level',
        description:
          'Visual representation of your note-taking consistency over time.',
      },
      {
        icon: 'pen-line',
        title: 'Tap to explore',
        description:
          'Click the top date view to open the full calendar with detailed daily breakdown.',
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

  folder_locking: {
    icon: 'shield-check',
    title: 'Folder Locking & Privacy',
    subtitle: 'Keep sensitive notes protected behind device security.',
    points: [
      {
        icon: 'shield-check',
        title: 'Biometrics & device passcode',
        description:
          'Unlock private folders with Face ID, fingerprint, or your device passcode every time you open them.',
      },
      {
        icon: 'folder-open',
        title: 'Hidden from quick feeds',
        description:
          'Notes inside locked folders stay out of your quick folder filter strip.',
      },
      {
        icon: 'cloud-off',
        title: 'Private by default',
        description:
          'Public link sharing is automatically disabled for notes inside locked folders.',
      },
    ],
    primaryAction: { label: 'Got it' },
  },

  public_sharing: {
    icon: 'sparkles',
    title: 'Public Note Sharing',
    subtitle: 'Share a clean, read-only web link to any note.',
    points: [
      {
        icon: 'info',
        title: 'Read-only live link',
        description:
          'Anyone with the link can view your note cleanly without an account; edits stay private to you.',
      },
      {
        icon: 'shield-check',
        title: 'Revoke or rotate anytime',
        description:
          'Add an optional passcode, rotate the link URL, or disable sharing immediately.',
      },
      {
        icon: 'layers',
        title: 'Locked folders stay safe',
        description:
          'Notes inside locked folders cannot be shared publicly until unlocked.',
      },
    ],
    primaryAction: { label: 'Got it' },
  },
};


/** Parses a persisted JSON background column; returns null when empty or malformed. */
export function parseBackground(raw: string | null | undefined): BackgroundSettings | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as BackgroundSettings) : null;
  } catch {
    return null;
  }
}
