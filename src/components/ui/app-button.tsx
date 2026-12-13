import React, { useState } from 'react';
import {
  Pressable,
  Animated,
  Text,
  ActivityIndicator,
  StyleSheet,
  StyleProp,
  ViewStyle,
  TextStyle,
  View,
} from 'react-native';
import { Radius, Shadows } from '@/constants/theme';
import { useAppTheme } from '@/hooks/use-app-theme';

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'accent'
  | 'danger'
  | 'outline'
  | 'ghost'
  | 'google';

interface AppButtonProps {
  title: string;
  onPress: () => void;
  variant?: ButtonVariant;
  loading?: boolean;
  disabled?: boolean;
  icon?: React.ReactNode;
  iconPosition?: 'left' | 'right';
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  size?: 'sm' | 'md' | 'lg';
}

export function AppButton({
  title,
  onPress,
  variant = 'primary',
  loading = false,
  disabled = false,
  icon,
  iconPosition = 'left',
  style,
  textStyle,
  size = 'md',
}: AppButtonProps) {
  const { isDark, colors } = useAppTheme();
  const [scaleAnim] = useState(() => new Animated.Value(1));

  const handlePressIn = () => {
    if (disabled || loading) return;
    Animated.spring(scaleAnim, {
      toValue: 0.955,
      speed: 42,
      bounciness: 3,
      useNativeDriver: true,
    }).start();
  };

  const handlePressOut = () => {
    if (disabled || loading) return;
    Animated.spring(scaleAnim, {
      toValue: 1,
      speed: 42,
      bounciness: 3,
      useNativeDriver: true,
    }).start();
  };

  const getBackgroundColor = () => {
    if (disabled && !loading) return colors.border;
    switch (variant) {
      case 'primary':
        return colors.primary;
      case 'accent':
        return colors.accent;
      case 'secondary':
        return colors.backgroundElement;
      case 'danger':
        return colors.danger;
      case 'google':
        return isDark ? '#1E293B' : '#FFFFFF';
      case 'outline':
      case 'ghost':
        return 'transparent';
      default:
        return colors.primary;
    }
  };

  const getTextColor = () => {
    if (disabled && !loading) return colors.textSecondary;
    switch (variant) {
      case 'primary':
        return colors.onPrimary;
      case 'accent':
        return '#FFFFFF';
      case 'secondary':
        return colors.text;
      case 'danger':
        return '#FFFFFF';
      case 'google':
        return isDark ? '#FFFFFF' : '#1F2937';
      case 'outline':
        return colors.primary;
      case 'ghost':
        return colors.textSecondary;
      default:
        return colors.onPrimary;
    }
  };

  const getMinHeight = () => {
    switch (size) {
      case 'sm':
        return 40;
      case 'lg':
        return 48;
      case 'md':
      default:
        return 44;
    }
  };

  const getFontSize = () => {
    switch (size) {
      case 'sm':
        return 13;
      case 'lg':
        return 14.5;
      case 'md':
      default:
        return 14;
    }
  };

  const isOutlined = variant === 'outline';
  const isGoogle = variant === 'google';

  return (
    <Animated.View style={[{ transform: [{ scale: scaleAnim }] }, style]}>
      <Pressable
        onPress={onPress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        disabled={disabled || loading}
        hitSlop={size === 'sm' ? { top: 4, bottom: 4, left: 4, right: 4 } : undefined}
        style={[
          styles.button,
          {
            backgroundColor: getBackgroundColor(),
            minHeight: getMinHeight(),
            borderColor: isOutlined ? colors.primary : isGoogle ? colors.border : 'transparent',
            borderWidth: isOutlined ? 1.25 : isGoogle ? 1 : 0,
            opacity: disabled && !loading ? 0.6 : 1,
          },
          variant === 'primary' || variant === 'accent' || isGoogle ? Shadows.button : null,
        ]}
      >
        {loading ? (
          <ActivityIndicator
            size="small"
            color={
              variant === 'outline' || variant === 'ghost'
                ? colors.primary
                : variant === 'primary'
                ? colors.onPrimary
                : isGoogle
                ? colors.text
                : '#FFFFFF'
            }
          />
        ) : (
          <>
            {icon && iconPosition === 'left' ? <View style={styles.iconBox}>{icon}</View> : null}
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.78}
              maxFontSizeMultiplier={1.18}
              style={[
                styles.text,
                {
                  color: getTextColor(),
                  fontSize: getFontSize(),
                },
                textStyle,
              ]}
            >
              {title}
            </Text>
            {icon && iconPosition === 'right' ? (
              <View style={styles.iconBoxRight}>{icon}</View>
            ) : null}
          </>
        )}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.md,
    paddingHorizontal: 14,
    paddingVertical: 8,
    width: '100%',
  },
  iconBox: {
    marginRight: 7,
    flexShrink: 0,
  },
  iconBoxRight: {
    marginLeft: 7,
    flexShrink: 0,
  },
  text: {
    fontWeight: '700',
    letterSpacing: -0.15,
    flexShrink: 1,
    textAlign: 'center',
  },
});
