import React, { useMemo } from 'react';
import { DarkTheme, DefaultTheme, ThemeProvider, Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { DatabaseProvider } from '@/database';
import { AppSecurityGate } from '@/components/security/app-security-gate';
import { AppThemeProvider, useAppTheme } from '@/hooks/use-app-theme';

SplashScreen.preventAutoHideAsync();

function RootNavigator() {
  const { isDark, colors: palette } = useAppTheme();

  const navTheme = useMemo(() => {
    const base = isDark ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: palette.primary,
        background: palette.background,
        card: palette.card,
        text: palette.text,
        border: palette.border,
        notification: palette.accent,
      },
    };
  }, [isDark, palette]);

  return (
    <ThemeProvider value={navTheme}>
      <DatabaseProvider>
        <AppSecurityGate>
          <StatusBar style={isDark ? 'light' : 'dark'} />
          <Stack
            screenOptions={{
              headerShown: false,
              animation: 'ios_from_right',
              animationDuration: 220,
              gestureEnabled: true,
              contentStyle: { backgroundColor: palette.background },
            }}
          >
            <Stack.Screen name="(tabs)" options={{ headerShown: false, animation: 'fade' }} />
            <Stack.Screen name="clientes" />
            <Stack.Screen name="categorias" />
            <Stack.Screen name="pagamentos" />
            <Stack.Screen name="fornecedores" />
            <Stack.Screen name="servicos" />
            <Stack.Screen name="fiado" />
            <Stack.Screen name="contas-pagar" />
            <Stack.Screen name="ordens-servico" />
            <Stack.Screen name="resumo-mei" />
            <Stack.Screen name="auditoria-lgpd" />
            <Stack.Screen
              name="onboarding"
              options={{
                animation: 'fade',
                animationDuration: 240,
                gestureEnabled: false,
              }}
            />
            <Stack.Screen
              name="termos-uso"
              options={{
                animation: 'fade_from_bottom',
                animationDuration: 200,
              }}
            />
            <Stack.Screen
              name="sobre-app"
              options={{
                animation: 'fade_from_bottom',
                animationDuration: 200,
              }}
            />
            <Stack.Screen
              name="auth-perfil"
              options={{
                animation: 'fade_from_bottom',
                animationDuration: 200,
              }}
            />
            <Stack.Screen
              name="atualizacoes"
              options={{
                animation: 'fade_from_bottom',
                animationDuration: 200,
              }}
            />
            <Stack.Screen
              name="apoiar"
              options={{
                animation: 'fade_from_bottom',
                animationDuration: 200,
              }}
            />
          </Stack>
        </AppSecurityGate>
      </DatabaseProvider>
    </ThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <AppThemeProvider>
      <RootNavigator />
    </AppThemeProvider>
  );
}
