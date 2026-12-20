import { DarkTheme, DefaultTheme, type Theme } from 'expo-router';

// Mirrors the CSS variables in global.css for places that need plain colour values (navigation, icons in JS).
export const THEME = {
  light: {
    background: 'hsl(340 60% 99%)',
    foreground: 'hsl(335 30% 14%)',
    card: 'hsl(0 0% 100%)',
    primary: 'hsl(335 76% 46%)',
    primaryForeground: 'hsl(0 0% 100%)',
    secondary: 'hsl(335 85% 95%)',
    mutedForeground: 'hsl(335 10% 40%)',
    border: 'hsl(335 30% 90%)',
    destructive: 'hsl(0 72% 46%)',
  },
  dark: {
    background: 'hsl(335 25% 7%)',
    foreground: 'hsl(335 20% 96%)',
    card: 'hsl(335 22% 11%)',
    primary: 'hsl(335 85% 66%)',
    primaryForeground: 'hsl(335 45% 10%)',
    secondary: 'hsl(335 30% 18%)',
    mutedForeground: 'hsl(335 12% 68%)',
    border: 'hsl(335 20% 20%)',
    destructive: 'hsl(0 70% 60%)',
  },
};

export const NAV_THEME: Record<'light' | 'dark', Theme> = {
  light: {
    ...DefaultTheme,
    colors: {
      ...DefaultTheme.colors,
      background: THEME.light.background,
      border: THEME.light.border,
      card: THEME.light.card,
      notification: THEME.light.destructive,
      primary: THEME.light.primary,
      text: THEME.light.foreground,
    },
  },
  dark: {
    ...DarkTheme,
    colors: {
      ...DarkTheme.colors,
      background: THEME.dark.background,
      border: THEME.dark.border,
      card: THEME.dark.card,
      notification: THEME.dark.destructive,
      primary: THEME.dark.primary,
      text: THEME.dark.foreground,
    },
  },
};
