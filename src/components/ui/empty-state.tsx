import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useAppTheme } from '@/hooks/use-app-theme';
import { AppButton } from './app-button';
import { FadeSlideIn } from './animated-primitives';

interface EmptyStateProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  actionTitle?: string;
  onAction?: () => void;
  actionIcon?: React.ReactNode;
}

export function EmptyState({
  icon,
  title,
  description,
  actionTitle,
  onAction,
  actionIcon,
}: EmptyStateProps) {
  const { colors } = useAppTheme();

  return (
    <FadeSlideIn duration={240} distance={10} style={styles.container}>
      <View
        style={[
          styles.iconCircle,
          {
            backgroundColor: colors.primarySoft,
            borderColor: colors.primaryBorder,
          },
        ]}
      >
        {icon}
      </View>
      <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
      <Text style={[styles.description, { color: colors.textSecondary }]}>{description}</Text>

      {actionTitle && onAction ? (
        <View style={styles.actionArea}>
          <AppButton
            title={actionTitle}
            onPress={onAction}
            icon={actionIcon}
            variant="primary"
            size="md"
          />
        </View>
      ) : null}
    </FadeSlideIn>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    paddingVertical: 44,
  },
  iconCircle: {
    width: 68,
    height: 68,
    borderRadius: 24,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 17,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 6,
    letterSpacing: -0.3,
  },
  description: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    maxWidth: 290,
  },
  actionArea: {
    width: '100%',
    maxWidth: 260,
    marginTop: 18,
  },
});
