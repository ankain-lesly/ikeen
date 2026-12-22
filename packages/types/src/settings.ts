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
  | 'info';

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

export interface FeatureGuideContent {
  icon: FeatureGuideIcon;
  title: string;
  subtitle?: string;
  points: readonly FeatureGuidePoint[];
  primaryAction?: FeatureGuideAction;
  secondaryAction?: FeatureGuideAction;
}

/** Standalone (non-badge) guides presented manually via presentGuide(id) */
export type StandaloneGuideId = 'agent_capabilities';

export type GuideId = NewFeatureId | StandaloneGuideId;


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
