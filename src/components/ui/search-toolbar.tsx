import React from 'react';
import {
  View,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  StyleProp,
  ViewStyle,
} from 'react-native';
import { AppIcon } from '@/components/brand/AppIcon';
import { Radius } from '@/constants/theme';
import { useAppTheme } from '@/hooks/use-app-theme';

interface SearchToolbarProps {
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  /** Exibe botão embutido à direita para leitura de código de barras */
  onScanPress?: () => void;
  containerStyle?: StyleProp<ViewStyle>;
}

export function SearchToolbar({
  value,
  onChangeText,
  placeholder = 'Buscar...',
  onScanPress,
  containerStyle,
}: SearchToolbarProps) {
  const { colors } = useAppTheme();

  return (
    <View
      style={[
        styles.searchBar,
        {
          backgroundColor: colors.card,
          borderColor: colors.border,
        },
        containerStyle,
      ]}
    >
      <AppIcon name="buscar" size={19} color={colors.textSecondary} accent={colors.accent} />

      <TextInput
        style={[styles.input, { color: colors.text }]}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        value={value}
        onChangeText={onChangeText}
        returnKeyType="search"
      />

      {value.trim().length > 0 ? (
        <TouchableOpacity
          onPress={() => onChangeText('')}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          style={[styles.clearBtn, { backgroundColor: colors.backgroundElement }]}
          accessibilityRole="button"
          accessibilityLabel="Limpar busca"
        >
          <AppIcon name="fechar" size={13} color={colors.textSecondary} accent={colors.textSecondary} strokeWidth={2.2} />
        </TouchableOpacity>
      ) : null}

      {onScanPress ? (
        <TouchableOpacity
          onPress={onScanPress}
          activeOpacity={0.72}
          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          style={[
            styles.scanBtn,
            {
              backgroundColor: colors.primarySoft,
              borderColor: colors.primaryBorder,
            },
          ]}
          accessibilityRole="button"
          accessibilityLabel="Escanear código de barras"
        >
          <AppIcon name="scanner" size={19} color={colors.primary} accent={colors.accent} />
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 46,
    borderRadius: Radius.md,
    borderWidth: 1,
    paddingLeft: 12,
    paddingRight: 7,
    gap: 8,
  },
  input: {
    flex: 1,
    fontSize: 14,
    fontWeight: '500',
    paddingVertical: 0,
  },
  clearBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scanBtn: {
    width: 38,
    height: 38,
    borderRadius: Radius.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
