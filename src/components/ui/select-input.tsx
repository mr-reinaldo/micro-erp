import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  FlatList,
  TextInput,
  Platform,
  KeyboardAvoidingView,
  useColorScheme,
} from 'react-native';
import { ChevronDown, Check, X, Search } from 'lucide-react-native';
import { Colors } from '@/constants/theme';
import { useAppSafeArea } from '@/hooks/use-app-safe-area';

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
}

export function SelectInput<T extends string | number>({
  label,
  placeholder = 'Selecione...',
  value,
  options,
  onSelect,
  disabled = false,
  required = false,
  searchable,
}: SelectInputProps<T>) {
  const scheme = useColorScheme();
  const colors = Colors[scheme === 'dark' ? 'dark' : 'light'];
  const { modalBottomInset } = useAppSafeArea();

  const [modalAberto, setModalAberto] = useState(false);
  const [busca, setBusca] = useState('');

  const opcaoSelecionada = options.find((opt) => opt.value === value);

  const deveMostrarBusca = searchable ?? options.length > 5;

  const opcoesFiltradas = deveMostrarBusca && busca.trim()
    ? options.filter((opt) =>
        opt.label.toLowerCase().includes(busca.trim().toLowerCase()) ||
        (opt.subtitle && opt.subtitle.toLowerCase().includes(busca.trim().toLowerCase()))
      )
    : options;

  const selecionar = (val: T) => {
    onSelect(val);
    setModalAberto(false);
    setBusca('');
  };

  return (
    <View style={styles.container}>
      {label && (
        <Text style={[styles.label, { color: colors.text }]}>
          {label} {required && <Text style={{ color: colors.danger }}>*</Text>}
        </Text>
      )}

      <TouchableOpacity
        style={[
          styles.trigger,
          {
            backgroundColor: colors.card,
            borderColor: colors.border,
            opacity: disabled ? 0.6 : 1,
          },
        ]}
        activeOpacity={0.7}
        disabled={disabled}
        onPress={() => setModalAberto(true)}>
        <View style={styles.triggerContent}>
          {opcaoSelecionada?.color && (
            <View style={[styles.colorDot, { backgroundColor: opcaoSelecionada.color }]} />
          )}
          {opcaoSelecionada?.icon && (
            <View style={styles.iconBox}>{opcaoSelecionada.icon}</View>
          )}
          <Text
            style={[
              styles.triggerText,
              {
                color: opcaoSelecionada ? colors.text : colors.textSecondary,
                fontWeight: opcaoSelecionada ? '600' : '400',
              },
            ]}
            numberOfLines={1}>
            {opcaoSelecionada ? opcaoSelecionada.label : placeholder}
          </Text>
        </View>

        <ChevronDown size={18} color={colors.textSecondary} />
      </TouchableOpacity>

      <Modal
        animationType="slide"
        transparent={true}
        visible={modalAberto}
        onRequestClose={() => setModalAberto(false)}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalOverlay}>
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={() => setModalAberto(false)}
          />

          <View style={[styles.modalSheet, { backgroundColor: colors.card, paddingBottom: modalBottomInset }]}>
            {/* Header */}
            <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>
                {label || 'Selecione uma opção'}
              </Text>
              <TouchableOpacity
                onPress={() => setModalAberto(false)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                <X size={22} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            {/* Busca opcional */}
            {deveMostrarBusca && (
              <View style={[styles.searchBox, { backgroundColor: colors.backgroundElement, borderColor: colors.border }]}>
                <Search size={16} color={colors.textSecondary} />
                <TextInput
                  style={[styles.searchInput, { color: colors.text }]}
                  placeholder="Pesquisar..."
                  placeholderTextColor={colors.textSecondary}
                  value={busca}
                  onChangeText={setBusca}
                  clearButtonMode="while-editing"
                />
              </View>
            )}

            {/* Lista de Opções */}
            <FlatList
              data={opcoesFiltradas}
              keyExtractor={(item) => String(item.value)}
              contentContainerStyle={styles.listContent}
              renderItem={({ item }) => {
                const ativo = item.value === value;
                return (
                  <TouchableOpacity
                    style={[
                      styles.optionRow,
                      {
                        backgroundColor: ativo ? colors.backgroundElement : 'transparent',
                        borderBottomColor: colors.border,
                      },
                    ]}
                    activeOpacity={0.7}
                    onPress={() => selecionar(item.value)}>
                    <View style={styles.optionLeft}>
                      {item.color && (
                        <View style={[styles.colorDot, { backgroundColor: item.color }]} />
                      )}
                      {item.icon && <View style={styles.iconBox}>{item.icon}</View>}
                      <View>
                        <Text
                          style={[
                            styles.optionLabel,
                            {
                              color: ativo ? colors.primary : colors.text,
                              fontWeight: ativo ? '700' : '500',
                            },
                          ]}>
                          {item.label}
                        </Text>
                        {item.subtitle && (
                          <Text style={[styles.optionSub, { color: colors.textSecondary }]}>
                            {item.subtitle}
                          </Text>
                        )}
                      </View>
                    </View>

                    {ativo && <Check size={18} color={colors.primary} />}
                  </TouchableOpacity>
                );
              }}
            />
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: 12,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 6,
  },
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
  },
  triggerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 8,
  },
  colorDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    marginRight: 10,
  },
  iconBox: {
    marginRight: 10,
  },
  triggerText: {
    fontSize: 14,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '75%',
    paddingBottom: Platform.OS === 'ios' ? 34 : 20,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 16,
    borderBottomWidth: 1,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 16,
    marginVertical: 10,
    paddingHorizontal: 12,
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  optionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  optionLabel: {
    fontSize: 15,
  },
  optionSub: {
    fontSize: 12,
    marginTop: 2,
  },
});
