import React from 'react';
import { Text, ActivityIndicator, StyleSheet } from 'react-native';
import { useAppTheme } from '@/hooks/use-app-theme';
import { FadeSlideIn, PulseView } from './animated-primitives';

interface LoadingStateProps {
  message?: string;
}

export function LoadingState({ message = 'Carregando...' }: LoadingStateProps) {
  const { colors } = useAppTheme();

  return (
    <FadeSlideIn duration={200} distance={8} style={styles.container}>
      <PulseView
        style={[
          styles.spinnerHalo,
          {
            backgroundColor: colors.primarySoft,
            borderColor: colors.primaryBorder,
          },
        ]}
      >
        <ActivityIndicator size="large" color={colors.primary} />
      </PulseView>
      {message ? (
        <Text style={[styles.message, { color: colors.textSecondary }]}>{message}</Text>
      ) : null}
    </FadeSlideIn>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    minHeight: 200,
  },
  spinnerHalo: {
    width: 64,
    height: 64,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  message: {
    marginTop: 14,
    fontSize: 14,
    fontWeight: '500',
  },
});
