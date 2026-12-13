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
    lightCss: 'linear-gradient(135deg, #fdfaf3 0%, #f5ebd6 100%)',
    darkCss: 'linear-gradient(135deg, #211f1b 0%, #1a1814 100%)',
    lightColors: ['#fdfaf3', '#f5ebd6'],
    darkColors: ['#211f1b', '#1a1814'],
  },
  {
    id: 'slate-mist',
    label: 'Slate Mist',
    lightCss: 'linear-gradient(135deg, #f4f7fb 0%, #e4ebf5 100%)',
    darkCss: 'linear-gradient(135deg, #171c26 0%, #11151d 100%)',
    lightColors: ['#f4f7fb', '#e4ebf5'],
    darkColors: ['#171c26', '#11151d'],
  },
  {
    id: 'forest-dusk',
    label: 'Forest Dusk',
    lightCss: 'linear-gradient(135deg, #f2f7f4 0%, #dfece4 100%)',
    darkCss: 'linear-gradient(135deg, #14211b 0%, #0f1914 100%)',
    lightColors: ['#f2f7f4', '#dfece4'],
    darkColors: ['#14211b', '#0f1914'],
  },
  {
    id: 'rose-quartz',
    label: 'Soft Clay',
    lightCss: 'linear-gradient(135deg, #fdf5f3 0%, #f4e2dd 100%)',
    darkCss: 'linear-gradient(135deg, #24191a 0%, #1b1314 100%)',
    lightColors: ['#fdf5f3', '#f4e2dd'],
    darkColors: ['#24191a', '#1b1314'],
  },
  {
    id: 'midnight-ink',
    label: 'Midnight Ink',
    lightCss: 'linear-gradient(135deg, #eef0f8 0%, #dde2f0 100%)',
    darkCss: 'linear-gradient(135deg, #161829 0%, #0e101c 100%)',
    lightColors: ['#eef0f8', '#dde2f0'],
    darkColors: ['#161829', '#0e101c'],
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
