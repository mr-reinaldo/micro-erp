/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://unistyl.es/), etc.
 */

import '@/global.css';

import { Platform } from 'react-native';
import { palette, brand } from './brand';

export const Colors = {
  light: {
    primary: palette.primary, // #0F6B73 (Verde-petróleo da marca)
    primaryDeep: palette.primaryDeep,
    accent: palette.accent, // #FF7043 (Brasa)
    text: palette.ink, // #0B1B1E
    background: '#F6F9FA',
    backgroundElement: '#EDF3F4',
    backgroundSelected: '#DFEBEC',
    textSecondary: brand.light.textMuted, // #4B5E62
    success: '#0F766E',
    warning: '#D97706',
    danger: '#E11D48',
    border: brand.light.border, // #D6E2E4
    card: '#FFFFFF',
    surface: brand.light.surface,
  },
  dark: {
    primary: '#2DB7C2', // Teal luminoso para alto contraste no escuro
    primaryDeep: palette.primaryDeep,
    accent: palette.accent, // #FF7043
    text: palette.ivory, // #FFF4DC
    background: '#041417',
    backgroundElement: '#0A2A30',
    backgroundSelected: '#14444C',
    textSecondary: brand.dark.textMuted, // #9FB7BB
    success: '#2DD4BF',
    warning: '#FBBF24',
    danger: '#FB7185',
    border: brand.dark.border, // #14444C
    card: '#082025',
    surface: brand.dark.surface,
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;

export const Shadows = {
  card: Platform.select({
    android: {
      elevation: 2,
    },
    default: {
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.05,
      shadowRadius: 6,
    },
  }),
  modal: Platform.select({
    android: {
      elevation: 16,
    },
    default: {
      shadowColor: '#000',
      shadowOffset: { width: 0, height: -4 },
      shadowOpacity: 0.16,
      shadowRadius: 16,
    },
  }),
  button: Platform.select({
    android: {
      elevation: 2,
    },
    default: {
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.08,
      shadowRadius: 4,
    },
  }),
};
