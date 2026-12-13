/**
 * Sistema de Design e Tokens Visuais — Micro ERP.
 * Superfícies neutras de alto contraste para leitura limpa sem fadiga visual,
 * reservando o verde-petróleo da marca para ações principais e destaques.
 */

import { Platform } from 'react-native';

export const Colors = {
  light: {
    primary: '#0F6B73',
    onPrimary: '#FFFFFF',
    primaryDeep: '#083338',
    primarySoft: '#E6F4F5',
    primaryBorder: '#B6DFE2',
    accent: '#EA580C',
    accentSoft: '#FFEDD5',
    text: '#0F172A',
    textSecondary: '#475569',
    textMuted: '#64748B',
    background: '#F8FAFC',
    backgroundElement: '#F1F5F9',
    backgroundSelected: '#E2E8F0',
    tabActivePill: '#E0F2F1',
    heroBackground: '#0B363C',
    heroSurface: 'rgba(255, 255, 255, 0.10)',
    heroBorder: 'rgba(255, 255, 255, 0.18)',
    success: '#15803D',
    successSoft: '#DCFCE7',
    successBorder: '#BBF7D0',
    warning: '#B45309',
    warningSoft: '#FEF3C7',
    warningBorder: '#FDE68A',
    danger: '#BE123C',
    dangerSoft: '#FFE4E6',
    dangerBorder: '#FECDD3',
    border: '#E2E8F0',
    borderStrong: '#CBD5E1',
    card: '#FFFFFF',
    surface: '#F8FAFC',
  },
  dark: {
    primary: '#2DD4BF',
    onPrimary: '#042F2E',
    primaryDeep: '#06252B',
    primarySoft: '#112F33',
    primaryBorder: '#1E4E54',
    accent: '#FB923C',
    accentSoft: '#2E1B11',
    text: '#F8FAFC',
    textSecondary: '#94A3B8',
    textMuted: '#8596AB',
    background: '#0B1115',
    backgroundElement: '#1B2730',
    backgroundSelected: '#243440',
    tabActivePill: '#13383C',
    heroBackground: '#0F2A30',
    heroSurface: 'rgba(255, 255, 255, 0.07)',
    heroBorder: 'rgba(45, 212, 191, 0.24)',
    success: '#4ADE80',
    successSoft: '#0D281D',
    successBorder: '#164E35',
    warning: '#FBBF24',
    warningSoft: '#2A200B',
    warningBorder: '#785716',
    danger: '#FB7185',
    dangerSoft: '#2B1219',
    dangerBorder: '#581D2B',
    border: '#23323B',
    borderStrong: '#334854',
    card: '#131C22',
    surface: '#131C22',
  },
} as const;

export type ThemeColors = (typeof Colors)['light'] | (typeof Colors)['dark'];
export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    sans: 'system-ui',
    serif: 'ui-serif',
    rounded: 'ui-rounded',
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

export const Radius = {
  sm: 10,
  md: 12,
  lg: 16,
  xl: 20,
  pill: 999,
} as const;

export const TabularNums = {
  fontVariant: ['tabular-nums' as const],
};

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;

export const Shadows = {
  card: Platform.select({
    android: {
      elevation: 1,
      shadowColor: 'rgba(15, 23, 42, 0.25)',
    },
    default: {
      shadowColor: '#0F172A',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.04,
      shadowRadius: 6,
    },
  }),
  floating: Platform.select({
    android: {
      elevation: 6,
      shadowColor: '#0F172A',
    },
    default: {
      shadowColor: '#0F172A',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.12,
      shadowRadius: 12,
    },
  }),
  modal: Platform.select({
    android: {
      elevation: 16,
      shadowColor: '#000000',
    },
    default: {
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: -4 },
      shadowOpacity: 0.18,
      shadowRadius: 18,
    },
  }),
  button: Platform.select({
    android: {
      elevation: 1,
      shadowColor: '#0F172A',
    },
    default: {
      shadowColor: '#0F172A',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.07,
      shadowRadius: 4,
    },
  }),
};
