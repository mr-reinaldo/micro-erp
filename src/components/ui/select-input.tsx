import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Platform,
  UIManager,
  LayoutAnimation,
  StyleProp,
  ViewStyle,
  Animated,
  Easing,
} from 'react-native';
import { ChevronDown } from 'lucide-react-native';
import { AppIcon } from '@/components/brand/AppIcon';
import type { IconName } from '@/components/brand/icons';
import { Radius, Shadows } from '@/constants/theme';
import { useAppTheme } from '@/hooks/use-app-theme';
import { normalizarTextoBusca } from '@/utils/text';

const isFabricEnabled = Boolean(
  (globalThis as Record<string, unknown>).nativeFabricUIManager,
);
if (
  Platform.OS === 'android' &&
  !isFabricEnabled &&
  UIManager.setLayoutAnimationEnabledExperimental
) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

export interface SelectOption<T = string | number> {
  label: string;
  value: T;
  subtitle?: string;
  color?: string;
  icon?: React.ReactNode;
}

interface SelectInputProps<T = string | number> {
  label?: string;
  placeholder?: string;
  value?: T | null;
  options: SelectOption<T>[];
  onSelect: (value: T) => void;
  disabled?: boolean;
  required?: boolean;
  searchable?: boolean;
  helperText?: string;
  error?: string;
  /** Variante compacta sem margem extra, ideal para barras de filtro superiores */
  compact?: boolean;
  /** Ícone autoral opcional exibido à esquerda do valor selecionado */
  leftIcon?: IconName;
  isOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  dropdownMaxHeight?: number;
  containerStyle?: StyleProp<ViewStyle>;
}

export function SelectInput<T extends string | number>({
  label,
  placeholder = 'Selecione uma opção...',
  value,
  options,
  onSelect,
  disabled = false,
  required = false,
  searchable,
  helperText,
  error,
  compact = false,
  leftIcon,
  isOpen,
  onOpenChange,
  dropdownMaxHeight,
  containerStyle,
}: SelectInputProps<T>) {
  const { colors } = useAppTheme();

  const [abertoInterno, setAbertoInterno] = useState(false);
  const isControlled = isOpen !== undefined;
  const aberto = isControlled ? isOpen : abertoInterno;
  const [busca, setBusca] = useState('');
  const [chevronAnim] = useState(() => new Animated.Value(0));
  const [dropdownOpacity] = useState(() => new Animated.Value(0));
  const [dropdownTranslateY] = useState(() => new Animated.Value(-8));

  const opcaoSelecionada = options.find((opt) => opt.value === value);
  const deveMostrarBusca = searchable ?? options.length > 5;

  const buscaNorm = normalizarTextoBusca(busca.trim());
  const opcoesFiltradas =
    deveMostrarBusca && buscaNorm
      ? options.filter(
          (opt) =>
            normalizarTextoBusca(opt.label).includes(buscaNorm) ||
            (opt.subtitle && normalizarTextoBusca(opt.subtitle).includes(buscaNorm)),
        )
      : options;

  useEffect(() => {
    Animated.timing(chevronAnim, {
      toValue: aberto ? 1 : 0,
      duration: 190,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();

    if (aberto) {
      dropdownOpacity.setValue(0);
      dropdownTranslateY.setValue(-8);
      Animated.parallel([
        Animated.timing(dropdownOpacity, {
          toValue: 1,
          duration: 180,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.spring(dropdownTranslateY, {
          toValue: 0,
          speed: 26,
          bounciness: 4,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      setBusca('');
    }
  }, [aberto, chevronAnim, dropdownOpacity, dropdownTranslateY]);

  const chevronRotate = chevronAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '180deg'],
  });

  const aplicarEstadoAberto = (next: boolean) => {
    if (!isControlled) {
      setAbertoInterno(next);
    }
    onOpenChange?.(next);
    if (!next) {
      setBusca('');
    }
  };

  const toggleAberto = () => {
    if (disabled) return;
    if (aberto) {
      Animated.parallel([
        Animated.timing(dropdownOpacity, {
          toValue: 0,
          duration: 120,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(dropdownTranslateY, {
          toValue: -6,
          duration: 120,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
      ]).start(({ finished }) => {
        if (finished) {
          aplicarEstadoAberto(false);
        }
      });
    } else {
      try {
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      } catch {
        // safe fallback
      }
      aplicarEstadoAberto(true);
    }
  };

  const selecionar = (val: T) => {
    onSelect(val);
    Animated.parallel([
      Animated.timing(dropdownOpacity, {
        toValue: 0,
        duration: 100,
        useNativeDriver: true,
      }),
      Animated.timing(dropdownTranslateY, {
        toValue: -6,
        duration: 100,
        useNativeDriver: true,
      }),
    ]).start(({ finished }) => {
      if (finished) {
        aplicarEstadoAberto(false);
      }
    });
  };

  return (
    <View style={[compact ? styles.containerCompact : styles.container, containerStyle]}>
      {label ? (
        <Text style={[styles.label, { color: colors.textSecondary }]}>
          {label} {required ? <Text style={{ color: colors.danger }}>*</Text> : null}
        </Text>
      ) : null}

      {/* Trigger do Select */}
      <TouchableOpacity
        style={[
          compact ? styles.triggerCompact : styles.trigger,
          {
            backgroundColor: colors.card,
            borderColor: error ? colors.danger : aberto ? colors.primary : colors.border,
            borderWidth: aberto ? 1.5 : 1,
            opacity: disabled ? 0.6 : 1,
          },
        ]}
        activeOpacity={0.75}
        disabled={disabled}
        onPress={toggleAberto}
      >
        <View style={styles.triggerContent}>
          {leftIcon ? (
            <View style={styles.iconBox}>
              <AppIcon
                name={leftIcon}
                size={17}
                color={aberto ? colors.primary : colors.textSecondary}
                accent={colors.accent}
              />
            </View>
          ) : null}
          {opcaoSelecionada?.color ? (
            <View style={[styles.colorDot, { backgroundColor: opcaoSelecionada.color }]} />
          ) : null}
          {opcaoSelecionada?.icon ? (
            <View style={styles.iconBox}>{opcaoSelecionada.icon}</View>
          ) : null}
          <Text
            style={[
              compact ? styles.triggerTextCompact : styles.triggerText,
              {
                color: opcaoSelecionada ? colors.text : colors.textMuted,
                fontWeight: opcaoSelecionada ? '600' : '400',
              },
            ]}
            numberOfLines={1}
            maxFontSizeMultiplier={1.15}
          >
            {opcaoSelecionada ? opcaoSelecionada.label : placeholder}
          </Text>
        </View>

        <Animated.View style={[styles.chevronBox, { transform: [{ rotate: chevronRotate }] }]}>
          <ChevronDown
            size={17}
            color={aberto ? colors.primary : colors.textSecondary}
            strokeWidth={aberto ? 2.4 : 2}
          />
        </Animated.View>
      </TouchableOpacity>

      {/* Dropdown Inline Expansível — Zero Modais Aninhados */}
      {aberto ? (
        <Animated.View
          style={[
            styles.dropdownContainer,
            {
              backgroundColor: colors.card,
              borderColor: colors.borderStrong,
              opacity: dropdownOpacity,
              transform: [{ translateY: dropdownTranslateY }],
            },
            Shadows.card,
          ]}
        >
          {deveMostrarBusca ? (
            <View
              style={[
                styles.searchBox,
                {
                  backgroundColor: colors.backgroundElement,
                  borderColor: colors.border,
                },
              ]}
            >
              <AppIcon name="buscar" size={15} color={colors.textSecondary} accent={colors.accent} />
              <TextInput
                style={[styles.searchInput, { color: colors.text }]}
                placeholder="Filtrar opções..."
                placeholderTextColor={colors.textMuted}
                value={busca}
                onChangeText={setBusca}
                autoFocus={false}
              />
              {busca.length > 0 ? (
                <TouchableOpacity
                  onPress={() => setBusca('')}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <AppIcon name="fechar" size={14} color={colors.textSecondary} accent={colors.textSecondary} />
                </TouchableOpacity>
              ) : null}
            </View>
          ) : null}

          <ScrollView
            nestedScrollEnabled={true}
            style={[styles.optionsScroll, dropdownMaxHeight ? { maxHeight: dropdownMaxHeight } : null]}
            contentContainerStyle={styles.optionsScrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={true}
          >
            {opcoesFiltradas.length === 0 ? (
              <View style={styles.emptyContainer}>
                <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
                  Nenhuma opção encontrada
                </Text>
              </View>
            ) : (
              opcoesFiltradas.map((item, index) => {
                const ativo = item.value === value;
                const isLast = index === opcoesFiltradas.length - 1;

                return (
                  <TouchableOpacity
                    key={String(item.value)}
                    style={[
                      styles.optionItem,
                      {
                        backgroundColor: ativo ? colors.primarySoft : 'transparent',
                        borderBottomColor: colors.border,
                        borderBottomWidth: isLast ? 0 : StyleSheet.hairlineWidth,
                      },
                    ]}
                    activeOpacity={0.7}
                    onPress={() => selecionar(item.value)}
                  >
                    <View style={styles.optionContent}>
                      {item.color ? (
                        <View style={[styles.colorDot, { backgroundColor: item.color }]} />
                      ) : null}
                      {item.icon ? <View style={styles.iconBox}>{item.icon}</View> : null}
                      <View style={styles.optionTextContainer}>
                        <Text
                          style={[
                            styles.optionLabel,
                            {
                              color: ativo ? colors.primary : colors.text,
                              fontWeight: ativo ? '700' : '500',
                            },
                          ]}
                          numberOfLines={2}
                        >
                          {item.label}
                        </Text>
                        {item.subtitle ? (
                          <Text
                            style={[styles.optionSubtitle, { color: colors.textSecondary }]}
                            numberOfLines={1}
                          >
                            {item.subtitle}
                          </Text>
                        ) : null}
                      </View>
                    </View>

                    {ativo ? (
                      <View style={[styles.checkCircle, { backgroundColor: colors.tabActivePill }]}>
                        <AppIcon name="confirmar" size={13} color={colors.primary} accent={colors.primary} strokeWidth={2.5} />
                      </View>
                    ) : null}
                  </TouchableOpacity>
                );
              })
            )}
          </ScrollView>
        </Animated.View>
      ) : null}

      {error ? (
        <Text style={[styles.helperText, { color: colors.danger }]}>{error}</Text>
      ) : helperText ? (
        <Text style={[styles.helperText, { color: colors.textSecondary }]}>{helperText}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: 12,
  },
  containerCompact: {
    marginBottom: 0,
  },
  label: {
    fontSize: 12.5,
    fontWeight: '600',
    marginBottom: 6,
  },
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 46,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
  },
  triggerCompact: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 44,
    borderRadius: Radius.md,
    paddingHorizontal: 10,
  },
  triggerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 8,
  },
  colorDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginRight: 10,
  },
  iconBox: {
    marginRight: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  triggerText: {
    fontSize: 14,
    flex: 1,
  },
  triggerTextCompact: {
    fontSize: 13,
    flex: 1,
  },
  chevronBox: {
    marginLeft: 4,
  },
  dropdownContainer: {
    marginTop: 6,
    borderRadius: Radius.md,
    borderWidth: 1,
    overflow: 'hidden',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    margin: 8,
    paddingHorizontal: 10,
    height: 42,
    borderRadius: Radius.sm,
    borderWidth: 1,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    paddingVertical: 0,
  },
  optionsScroll: {
    maxHeight: 220,
  },
  optionsScrollContent: {
    paddingVertical: 4,
  },
  optionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 11,
    paddingHorizontal: 14,
    minHeight: 44,
  },
  optionContent: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 8,
  },
  optionTextContainer: {
    flex: 1,
  },
  optionLabel: {
    fontSize: 14,
  },
  optionSubtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  checkCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyContainer: {
    paddingVertical: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: {
    fontSize: 13,
  },
  helperText: {
    fontSize: 12,
    marginTop: 4,
    marginLeft: 2,
  },
});
