import { useMemo } from 'react';
import { useColorScheme } from 'react-native';
import { useCSSVariable } from 'uniwind';
import { useSettingsStore } from '@/lib/settings/settings-store';

/**
 * Returns reactive theme colors directly extracted from Uniwind CSS variables.
 * Automatically updates when switching between light and dark modes.
 */
export function useTheme() {
  const systemScheme = useColorScheme();
  const theme = useSettingsStore((s) => s.theme);
  const colorScheme: 'light' | 'dark' =
    theme === 'system' ? (systemScheme === 'dark' ? 'dark' : 'light') : theme;

  const [
    background,
    foreground,
    text,
    textSecondary,
    backgroundElement,
    backgroundSelected,
    primary,
    tint,
    border,
    card,
  ] = useCSSVariable([
    '--color-background',
    '--color-foreground',
    '--color-text',
    '--color-text-secondary',
    '--color-background-element',
    '--color-background-selected',
    '--color-primary',
    '--color-tint',
    '--color-border',
    '--color-card',
  ]);

  return useMemo(
    () => ({
      colorScheme,
      background: background as string,
      foreground: foreground as string,
      text: text as string,
      textSecondary: textSecondary as string,
      backgroundElement: backgroundElement as string,
      backgroundSelected: backgroundSelected as string,
      primary: primary as string,
      tint: tint as string,
      border: border as string,
      card: card as string,
    }),
    [
      colorScheme,
      background,
      foreground,
      text,
      textSecondary,
      backgroundElement,
      backgroundSelected,
      primary,
      tint,
      border,
      card,
    ],
  );
}
