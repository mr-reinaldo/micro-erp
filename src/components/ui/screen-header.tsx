import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Logo } from '@/components/brand/Logo';
import { AppIcon } from '@/components/brand/AppIcon';
import type { IconName } from '@/components/brand/icons';
import { Radius, Shadows } from '@/constants/theme';
import { useAppSafeArea } from '@/hooks/use-app-safe-area';
import { useAppTheme } from '@/hooks/use-app-theme';
import { ScalePressable } from './animated-primitives';

interface ScreenHeaderProps {
  title?: string;
  subtitle?: string;
  showBrandLogo?: boolean;
  onBack?: () => void;
  actionLabel?: string;
  onAction?: () => void;
  actionIcon?: IconName;
  rightElement?: React.ReactNode;
  noBorder?: boolean;
}

export function ScreenHeader({
  title,
  subtitle,
  showBrandLogo = false,
  onBack,
  actionLabel,
  onAction,
  actionIcon = 'adicionar',
  rightElement,
  noBorder = false,
}: ScreenHeaderProps) {
  const { isDark, colors } = useAppTheme();
  const { topInset } = useAppSafeArea();

  return (
    <View
      style={[
        styles.wrapper,
        {
          paddingTop: topInset + 6,
          backgroundColor: colors.background,
          borderBottomColor: noBorder ? 'transparent' : colors.border,
          borderBottomWidth: noBorder ? 0 : StyleSheet.hairlineWidth,
        },
      ]}
    >
      <View style={styles.row}>
        {onBack ? (
          <ScalePressable
            activeScale={0.92}
            style={[
              styles.backBtn,
              {
                backgroundColor: colors.card,
                borderColor: colors.border,
              },
            ]}
            onPress={onBack}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityRole="button"
            accessibilityLabel="Voltar"
          >
            <AppIcon name="voltar" size={19} color={colors.text} accent={colors.accent} />
          </ScalePressable>
        ) : null}

        <View style={styles.titleBlock}>
          {showBrandLogo ? (
            <Logo variant="horizontal" mode={isDark ? 'dark' : 'light'} height={26} />
          ) : title ? (
            <Text
              style={[styles.title, { color: colors.text }]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.82}
              maxFontSizeMultiplier={1.15}
            >
              {title}
            </Text>
          ) : null}

          {subtitle ? (
            <Text
              style={[
                styles.subtitle,
                { color: colors.textSecondary, marginTop: showBrandLogo ? 3 : 1 },
              ]}
              numberOfLines={1}
              maxFontSizeMultiplier={1.15}
            >
              {subtitle}
            </Text>
          ) : null}
        </View>

        {actionLabel && onAction ? (
          <ScalePressable
            activeScale={0.94}
            style={[styles.primaryActionBtn, { backgroundColor: colors.primary }, Shadows.button]}
            onPress={onAction}
            hitSlop={{ top: 6, bottom: 6, left: 8, right: 8 }}
            accessibilityRole="button"
            accessibilityLabel={actionLabel}
          >
            <AppIcon
              name={actionIcon}
              size={15}
              color={colors.onPrimary}
              accent={colors.onPrimary}
              strokeWidth={2.3}
            />
            <Text
              style={[styles.primaryActionText, { color: colors.onPrimary }]}
              numberOfLines={1}
              maxFontSizeMultiplier={1.15}
            >
              {actionLabel}
            </Text>
          </ScalePressable>
        ) : rightElement ? (
          <View style={styles.rightSlot}>{rightElement}</View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    paddingHorizontal: 16,
    paddingBottom: 10,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  backBtn: {
    width: 42,
    height: 42,
    borderRadius: Radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  titleBlock: {
    flex: 1,
    justifyContent: 'center',
  },
  title: {
    fontSize: 19,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  subtitle: {
    fontSize: 12,
    fontWeight: '500',
  },
  primaryActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: Radius.pill,
    gap: 5,
    flexShrink: 0,
  },
  primaryActionText: {
    fontSize: 12.5,
    fontWeight: '700',
    letterSpacing: -0.15,
  },
  rightSlot: {
    alignItems: 'flex-end',
    justifyContent: 'center',
    flexShrink: 0,
  },
});
