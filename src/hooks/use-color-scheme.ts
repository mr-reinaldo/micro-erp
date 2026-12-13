import { useAppTheme } from './use-app-theme';

export function useColorScheme(): 'light' | 'dark' {
  return useAppTheme().effectiveScheme;
}
