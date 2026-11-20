import React from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  useColorScheme,
  StyleProp,
  ViewStyle,
} from 'react-native';
import { Colors } from '@/constants/theme';
import {
  formatCentavosToBRL,
  formatBpsToPercentual,
} from '@/utils/currency';
import {
  cleanDocument,
  formatDocument,
  isValidDocument,
} from '@/utils/document';
import { cleanPhone, formatPhone } from '@/utils/phone';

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
  containerStyle?: StyleProp<ViewStyle>;
}

export function CurrencyInput({
  label,
  required,
  centavos,
  onChangeCentavos,
  disabled = false,
  error,
  containerStyle,
}: CurrencyInputProps) {
  const scheme = useColorScheme();
  const colors = Colors[scheme === 'dark' ? 'dark' : 'light'];

  const handleChangeText = (rawText: string) => {
    // Remove qualquer caractere que não seja dígito
    const digitos = rawText.replace(/\D/g, '');
    const novoCentavos = digitos ? parseInt(digitos, 10) : 0;
    onChangeCentavos(novoCentavos);
  };

  return (
    <View style={[styles.container, containerStyle]}>
      {label ? (
        <Text style={[styles.label, { color: colors.text }]}>
          {label} {required ? <Text style={{ color: colors.danger }}>*</Text> : null}
        </Text>
      ) : null}

      <View
        style={[
          styles.inputWrapper,
          {
            backgroundColor: colors.card,
            borderColor: error ? colors.danger : colors.border,
            opacity: disabled ? 0.6 : 1,
          },
        ]}
      >
        <TextInput
          style={[styles.input, { color: colors.text, fontWeight: '600' }]}
          value={formatCentavosToBRL(centavos)}
          onChangeText={handleChangeText}
          keyboardType="numeric"
          editable={!disabled}
          selectTextOnFocus
        />
      </View>
      {error ? <Text style={[styles.errorText, { color: colors.danger }]}>{error}</Text> : null}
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
  const scheme = useColorScheme();
  const colors = Colors[scheme === 'dark' ? 'dark' : 'light'];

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
      <Text style={[styles.label, { color: colors.text }]}>
        {label} {required ? <Text style={{ color: colors.danger }}>*</Text> : null}
      </Text>

      <View
        style={[
          styles.inputWrapper,
          {
            backgroundColor: colors.card,
            borderColor: eInvalido ? colors.danger : colors.border,
            opacity: disabled ? 0.6 : 1,
          },
        ]}
      >
        <TextInput
          style={[styles.input, { color: colors.text }]}
          value={formatDocument(value)}
          onChangeText={handleChange}
          placeholder={placeholder}
          placeholderTextColor={colors.textSecondary}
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
  const scheme = useColorScheme();
  const colors = Colors[scheme === 'dark' ? 'dark' : 'light'];

  const handleChange = (rawText: string) => {
    const limpo = cleanPhone(rawText).slice(0, 11);
    const formatado = formatPhone(limpo);
    onChangePhone(limpo, formatado);
  };

  return (
    <View style={[styles.container, containerStyle]}>
      <Text style={[styles.label, { color: colors.text }]}>
        {label} {required ? <Text style={{ color: colors.danger }}>*</Text> : null}
      </Text>

      <View
        style={[
          styles.inputWrapper,
          {
            backgroundColor: colors.card,
            borderColor: colors.border,
            opacity: disabled ? 0.6 : 1,
          },
        ]}
      >
        <TextInput
          style={[styles.input, { color: colors.text }]}
          value={formatPhone(value)}
          onChangeText={handleChange}
          placeholder={placeholder}
          placeholderTextColor={colors.textSecondary}
          keyboardType="phone-pad"
          maxLength={15}
          editable={!disabled}
        />
      </View>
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
  disabled?: boolean;
  containerStyle?: StyleProp<ViewStyle>;
}

export function PercentInput({
  label = 'Taxa (%)',
  required,
  taxaBps,
  onChangeTaxaBps,
  disabled = false,
  containerStyle,
}: PercentInputProps) {
  const scheme = useColorScheme();
  const colors = Colors[scheme === 'dark' ? 'dark' : 'light'];

  const handleChange = (rawText: string) => {
    const digitos = rawText.replace(/\D/g, '');
    const novoBps = digitos ? parseInt(digitos, 10) : 0;
    onChangeTaxaBps(novoBps);
  };

  return (
    <View style={[styles.container, containerStyle]}>
      <Text style={[styles.label, { color: colors.text }]}>
        {label} {required ? <Text style={{ color: colors.danger }}>*</Text> : null}
      </Text>

      <View
        style={[
          styles.inputWrapper,
          {
            backgroundColor: colors.card,
            borderColor: colors.border,
            opacity: disabled ? 0.6 : 1,
          },
        ]}
      >
        <TextInput
          style={[styles.input, { color: colors.text, fontWeight: '600' }]}
          value={formatBpsToPercentual(taxaBps)}
          onChangeText={handleChange}
          keyboardType="numeric"
          editable={!disabled}
          selectTextOnFocus
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: 14,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 6,
    letterSpacing: -0.2,
  },
  inputWrapper: {
    borderWidth: 1.2,
    borderRadius: 12,
    height: 48,
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  input: {
    fontSize: 15,
    paddingVertical: 0,
  },
  errorText: {
    fontSize: 12,
    marginTop: 4,
  },
  hintText: {
    fontSize: 12,
    marginTop: 4,
  },
});
