import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  StyleProp,
  ViewStyle,
} from 'react-native';
import { Radius, TabularNums } from '@/constants/theme';
import { useAppTheme } from '@/hooks/use-app-theme';
import {
  formatCentavosToBRL,
  formatBpsToPercentual,
} from '@/utils/currency';
import {
  cleanDocument,
  formatDocument,
  isValidDocument,
} from '@/utils/document';
import { cleanPhone, formatPhone, isValidPhone } from '@/utils/phone';
import { addDays, formatDateBR, maskDateBR, parseBRDateToYMD, todayYMD } from '@/utils/date';

// ----------------------------------------------------------------------------
// 1. CURRENCY INPUT (Moeda sem floats, estritamente em Centavos Inteiros)
// ----------------------------------------------------------------------------
interface CurrencyInputProps {
  label?: string;
  required?: boolean;
  centavos: number;
  onChangeCentavos: (centavos: number) => void;
  placeholder?: string;
  disabled?: boolean;
  error?: string;
  helperText?: string;
  containerStyle?: StyleProp<ViewStyle>;
  large?: boolean;
}

export function CurrencyInput({
  label,
  required,
  centavos,
  onChangeCentavos,
  disabled = false,
  error,
  helperText,
  containerStyle,
  large = false,
}: CurrencyInputProps) {
  const { colors } = useAppTheme();

  const handleChangeText = (rawText: string) => {
    const digitos = rawText.replace(/\D/g, '');
    const novoCentavos = digitos ? parseInt(digitos, 10) : 0;
    onChangeCentavos(novoCentavos);
  };

  return (
    <View style={[styles.container, containerStyle]}>
      {label ? (
        <Text style={[styles.label, { color: colors.textSecondary }]}>
          {label} {required ? <Text style={{ color: colors.danger }}>*</Text> : null}
        </Text>
      ) : null}

      <View
        style={[
          large ? styles.inputWrapperLarge : styles.inputWrapper,
          {
            backgroundColor: colors.backgroundElement,
            borderColor: error ? colors.danger : colors.border,
            opacity: disabled ? 0.6 : 1,
          },
        ]}
      >
        <TextInput
          style={[
            large ? styles.inputLarge : styles.input,
            TabularNums,
            { color: colors.text, fontWeight: '700' },
          ]}
          value={formatCentavosToBRL(centavos)}
          onChangeText={handleChangeText}
          keyboardType="numeric"
          editable={!disabled}
          selectTextOnFocus
        />
      </View>
      {error ? (
        <Text style={[styles.errorText, { color: colors.danger }]}>{error}</Text>
      ) : helperText ? (
        <Text style={[styles.hintText, { color: colors.textSecondary }]}>{helperText}</Text>
      ) : null}
    </View>
  );
}

// ----------------------------------------------------------------------------
// 2. DOCUMENT INPUT (CPF ou CNPJ com máscara e validação em tempo real)
// ----------------------------------------------------------------------------
interface DocumentInputProps {
  label?: string;
  required?: boolean;
  value: string;
  onChangeDocument: (limpo: string, formatado: string, valido: boolean) => void;
  placeholder?: string;
  disabled?: boolean;
  containerStyle?: StyleProp<ViewStyle>;
}

export function DocumentInput({
  label = 'CPF ou CNPJ',
  required,
  value,
  onChangeDocument,
  placeholder = '000.000.000-00',
  disabled = false,
  containerStyle,
}: DocumentInputProps) {
  const { colors } = useAppTheme();

  const handleChange = (rawText: string) => {
    const limpo = cleanDocument(rawText).slice(0, 14);
    const formatado = formatDocument(limpo);
    const valido = isValidDocument(limpo);
    onChangeDocument(limpo, formatado, valido);
  };

  const limpo = cleanDocument(value);
  const estaIncompleto = limpo.length > 0 && limpo.length !== 11 && limpo.length !== 14;
  const eInvalido = (limpo.length === 11 || limpo.length === 14) && !isValidDocument(limpo);

  return (
    <View style={[styles.container, containerStyle]}>
      <Text style={[styles.label, { color: colors.textSecondary }]}>
        {label} {required ? <Text style={{ color: colors.danger }}>*</Text> : null}
      </Text>

      <View
        style={[
          styles.inputWrapper,
          {
            backgroundColor: colors.backgroundElement,
            borderColor: eInvalido ? colors.danger : colors.border,
            opacity: disabled ? 0.6 : 1,
          },
        ]}
      >
        <TextInput
          style={[styles.input, TabularNums, { color: colors.text }]}
          value={formatDocument(value)}
          onChangeText={handleChange}
          placeholder={placeholder}
          placeholderTextColor={colors.textMuted}
          keyboardType="numeric"
          maxLength={18}
          editable={!disabled}
        />
      </View>

      {eInvalido ? (
        <Text style={[styles.errorText, { color: colors.danger }]}>
          {limpo.length === 11 ? 'CPF inválido' : 'CNPJ inválido'}
        </Text>
      ) : estaIncompleto ? (
        <Text style={[styles.hintText, { color: colors.textSecondary }]}>
          Digite os {limpo.length <= 11 ? 11 : 14} dígitos do documento
        </Text>
      ) : null}
    </View>
  );
}

// ----------------------------------------------------------------------------
// 3. PHONE INPUT (Telefone fixo ou celular com DDD)
// ----------------------------------------------------------------------------
interface PhoneInputProps {
  label?: string;
  required?: boolean;
  value: string;
  onChangePhone: (limpo: string, formatado: string) => void;
  placeholder?: string;
  disabled?: boolean;
  containerStyle?: StyleProp<ViewStyle>;
}

export function PhoneInput({
  label = 'Telefone / WhatsApp',
  required,
  value,
  onChangePhone,
  placeholder = '(00) 00000-0000',
  disabled = false,
  containerStyle,
}: PhoneInputProps) {
  const { colors } = useAppTheme();

  const handleChange = (rawText: string) => {
    let digitos = cleanPhone(rawText);
    if (digitos.length >= 12 && digitos.startsWith('55')) {
      digitos = digitos.slice(2);
    }
    const limpo = digitos.slice(0, 11);
    const formatado = formatPhone(limpo);
    onChangePhone(limpo, formatado);
  };

  const limpoAtual = cleanPhone(value);
  const eInvalido =
    (limpoAtual.length === 10 || limpoAtual.length === 11) && !isValidPhone(limpoAtual);

  return (
    <View style={[styles.container, containerStyle]}>
      <Text style={[styles.label, { color: colors.textSecondary }]}>
        {label} {required ? <Text style={{ color: colors.danger }}>*</Text> : null}
      </Text>

      <View
        style={[
          styles.inputWrapper,
          {
            backgroundColor: colors.backgroundElement,
            borderColor: eInvalido ? colors.danger : colors.border,
            opacity: disabled ? 0.6 : 1,
          },
        ]}
      >
        <TextInput
          style={[styles.input, TabularNums, { color: colors.text }]}
          value={formatPhone(value)}
          onChangeText={handleChange}
          placeholder={placeholder}
          placeholderTextColor={colors.textMuted}
          keyboardType="phone-pad"
          maxLength={22}
          editable={!disabled}
        />
      </View>

      {eInvalido ? (
        <Text style={[styles.errorText, { color: colors.danger }]}>Telefone ou DDD inválido</Text>
      ) : null}
    </View>
  );
}

// ----------------------------------------------------------------------------
// 4. PERCENT INPUT (Taxas ou Margens em basis points / duas casas decimais)
// ----------------------------------------------------------------------------
interface PercentInputProps {
  label?: string;
  required?: boolean;
  taxaBps: number;
  onChangeTaxaBps: (bps: number) => void;
  helperText?: string;
  disabled?: boolean;
  containerStyle?: StyleProp<ViewStyle>;
}

export function PercentInput({
  label = 'Taxa (%)',
  required,
  taxaBps,
  onChangeTaxaBps,
  helperText = 'Digite os números (ex: 349 = 3,49%)',
  disabled = false,
  containerStyle,
}: PercentInputProps) {
  const { colors } = useAppTheme();

  const handleChange = (rawText: string) => {
    const digitos = rawText.replace(/\D/g, '');
    const novoBps = digitos ? parseInt(digitos, 10) : 0;
    onChangeTaxaBps(novoBps);
  };

  return (
    <View style={[styles.container, containerStyle]}>
      <Text style={[styles.label, { color: colors.textSecondary }]}>
        {label} {required ? <Text style={{ color: colors.danger }}>*</Text> : null}
      </Text>

      <View
        style={[
          styles.inputWrapper,
          {
            backgroundColor: colors.backgroundElement,
            borderColor: colors.border,
            opacity: disabled ? 0.6 : 1,
          },
        ]}
      >
        <TextInput
          style={[styles.input, TabularNums, { color: colors.text, fontWeight: '700' }]}
          value={formatBpsToPercentual(taxaBps)}
          onChangeText={handleChange}
          keyboardType="numeric"
          editable={!disabled}
          selectTextOnFocus
        />
      </View>
      {helperText ? (
        <Text style={[styles.hintText, { color: colors.textSecondary }]}>{helperText}</Text>
      ) : null}
    </View>
  );
}

// ----------------------------------------------------------------------------
// 5. DATE INPUT (Máscara DD/MM/AAAA sincronizada com YYYY-MM-DD)
// ----------------------------------------------------------------------------
interface DateInputProps {
  label?: string;
  required?: boolean;
  /** Data em formato YYYY-MM-DD */
  valueYMD: string;
  onChangeYMD: (ymd: string, valido: boolean) => void;
  placeholder?: string;
  disabled?: boolean;
  showQuickPresets?: boolean;
  containerStyle?: StyleProp<ViewStyle>;
}

export function DateInput({
  label = 'Data de Vencimento',
  required,
  valueYMD,
  onChangeYMD,
  placeholder = 'DD/MM/AAAA',
  disabled = false,
  showQuickPresets = false,
  containerStyle,
}: DateInputProps) {
  const { colors } = useAppTheme();

  const [display, setDisplay] = useState(() => formatDateBR(valueYMD));
  const lastEmittedYMDRef = useRef(valueYMD);

  useEffect(() => {
    if (valueYMD !== lastEmittedYMDRef.current) {
      lastEmittedYMDRef.current = valueYMD;
      setDisplay(formatDateBR(valueYMD));
    }
  }, [valueYMD]);

  const handleChange = (rawText: string) => {
    const trimmed = rawText.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      const br = formatDateBR(trimmed);
      const parsed = parseBRDateToYMD(br);
      if (parsed) {
        setDisplay(br);
        lastEmittedYMDRef.current = parsed;
        onChangeYMD(parsed, true);
        return;
      }
    }

    const masked = maskDateBR(rawText);
    setDisplay(masked);
    if (masked.length === 10) {
      const parsed = parseBRDateToYMD(masked);
      if (parsed) {
        lastEmittedYMDRef.current = parsed;
        onChangeYMD(parsed, true);
      } else {
        lastEmittedYMDRef.current = '';
        onChangeYMD('', false);
      }
    } else {
      lastEmittedYMDRef.current = '';
      onChangeYMD('', false);
    }
  };

  const aplicarPreset = (dias: number) => {
    if (disabled) return;
    const ymd = dias === 0 ? todayYMD() : addDays(todayYMD(), dias);
    setDisplay(formatDateBR(ymd));
    lastEmittedYMDRef.current = ymd;
    onChangeYMD(ymd, true);
  };

  const invalida = display.length === 10 && !parseBRDateToYMD(display);

  return (
    <View style={[styles.container, containerStyle]}>
      <Text style={[styles.label, { color: colors.textSecondary }]}>
        {label} {required ? <Text style={{ color: colors.danger }}>*</Text> : null}
      </Text>

      <View
        style={[
          styles.inputWrapper,
          {
            backgroundColor: colors.backgroundElement,
            borderColor: invalida ? colors.danger : colors.border,
            opacity: disabled ? 0.6 : 1,
          },
        ]}
      >
        <TextInput
          style={[styles.input, TabularNums, { color: colors.text, fontWeight: '600' }]}
          value={display}
          onChangeText={handleChange}
          placeholder={placeholder}
          placeholderTextColor={colors.textMuted}
          keyboardType="numeric"
          maxLength={12}
          editable={!disabled}
        />
      </View>

      {showQuickPresets && !disabled ? (
        <View style={styles.presetsRow}>
          {[
            { label: 'Hoje', dias: 0 },
            { label: '+7 dias', dias: 7 },
            { label: '+30 dias', dias: 30 },
          ].map((preset) => (
            <TouchableOpacity
              key={preset.label}
              onPress={() => aplicarPreset(preset.dias)}
              activeOpacity={0.75}
              hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
              style={[
                styles.presetBtn,
                {
                  backgroundColor: colors.backgroundElement,
                  borderColor: colors.border,
                },
              ]}
            >
              <Text style={[styles.presetText, { color: colors.textSecondary }]}>
                {preset.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      ) : null}

      {invalida ? (
        <Text style={[styles.errorText, { color: colors.danger }]}>Data inválida (use DD/MM/AAAA)</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: 14,
  },
  label: {
    fontSize: 12.5,
    fontWeight: '600',
    marginBottom: 6,
  },
  inputWrapper: {
    borderWidth: 1,
    borderRadius: Radius.md,
    height: 46,
    justifyContent: 'center',
    paddingHorizontal: 13,
  },
  inputWrapperLarge: {
    borderWidth: 1,
    borderRadius: Radius.lg,
    height: 54,
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  input: {
    fontSize: 15,
    paddingVertical: 0,
  },
  inputLarge: {
    fontSize: 20,
    paddingVertical: 0,
    letterSpacing: -0.3,
  },
  errorText: {
    fontSize: 12,
    marginTop: 4,
  },
  hintText: {
    fontSize: 12,
    marginTop: 4,
  },
  presetsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
  },
  presetBtn: {
    flex: 1,
    minHeight: 38,
    borderRadius: Radius.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  presetText: {
    fontSize: 12,
    fontWeight: '700',
  },
});
