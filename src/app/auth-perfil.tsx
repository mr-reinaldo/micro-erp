import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  TextInput,
  Alert,
  Switch,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useDatabase } from '@/database';
import { appConfiguracoes } from '@/database/schema';
import { nowISO } from '@/utils/date';
import { isValidDocument } from '@/utils/document';
import { isValidPhone } from '@/utils/phone';
import { AppIcon } from '@/components/brand/AppIcon';
import { Radius, Shadows } from '@/constants/theme';
import { useAppSafeArea } from '@/hooks/use-app-safe-area';
import { useAppTheme } from '@/hooks/use-app-theme';
import { ScreenHeader } from '@/components/ui/screen-header';
import { AppButton } from '@/components/ui/app-button';
import { SelectInput } from '@/components/ui/select-input';
import { DocumentInput, PhoneInput } from '@/components/ui/masked-inputs';
import {
  AppSettingsService,
  type AuthUserProfile,
  type SecurityPreferences,
  type ThemePreference,
} from '@/services/app-settings.service';
import {
  autenticarOperadorLocal,
  verificarDisponibilidadeBiometria,
} from '@/components/security/app-security-gate';

export default function AuthPerfilScreen() {
  const db = useDatabase();
  const router = useRouter();
  const { themeMode, setThemeMode, colors } = useAppTheme();
  const { bottomInset } = useAppSafeArea();

  const [usuario, setUsuario] = useState<AuthUserProfile | null>(null);
  const [salvando, setSalvando] = useState(false);

  const [nomeFantasia, setNomeFantasia] = useState('');
  const [nomeOperador, setNomeOperador] = useState('');
  const [documentoLoja, setDocumentoLoja] = useState('');
  const [telefoneLoja, setTelefoneLoja] = useState('');
  const [emailOperador, setEmailOperador] = useState('');

  const [secPrefs, setSecPrefs] = useState<SecurityPreferences>({
    biometriaAtiva: false,
    protegerCapturaTela: false,
  });

  const carregarPerfil = useCallback(async () => {
    try {
      const [perfil, seguranca] = await Promise.all([
        AppSettingsService.getAuthUser(),
        AppSettingsService.getSecurityPrefs(),
      ]);
      setUsuario(perfil);
      setSecPrefs(seguranca);
      if (perfil) {
        setNomeFantasia(perfil.nomeFantasia ?? perfil.nome ?? '');
        setNomeOperador(perfil.nome ?? '');
        setDocumentoLoja(perfil.documentoLoja ?? '');
        setTelefoneLoja(perfil.telefoneLoja ?? '');
        setEmailOperador(perfil.email === 'operador@local' ? '' : perfil.email ?? '');
      }
    } catch {
      // ignora erro de leitura inicial
    }
  }, []);

  useEffect(() => {
    carregarPerfil();
  }, [carregarPerfil]);

  const upsertConfig = async (chave: string, valor: string) => {
    await db
      .insert(appConfiguracoes)
      .values({ chave, valor, updatedAt: nowISO() })
      .onConflictDoUpdate({
        target: appConfiguracoes.chave,
        set: { valor, updatedAt: nowISO() },
      });
  };

  const handleSalvarEstabelecimento = async () => {
    if (!nomeFantasia.trim() && !nomeOperador.trim()) {
      Alert.alert('Validação', 'Informe o nome fantasia da loja ou do responsável.');
      return;
    }
    if (documentoLoja.trim() && !isValidDocument(documentoLoja)) {
      Alert.alert('Documento Inválido', 'Confira os dígitos do CPF ou CNPJ informado.');
      return;
    }
    if (telefoneLoja.trim() && !isValidPhone(telefoneLoja)) {
      Alert.alert('Telefone Inválido', 'Informe um DDD e número de WhatsApp válido (10 ou 11 dígitos).');
      return;
    }

    try {
      setSalvando(true);
      const nomePrincipal = nomeOperador.trim() || nomeFantasia.trim();
      const fantasia = nomeFantasia.trim() || nomePrincipal;

      const perfilLocal: AuthUserProfile = {
        id: usuario?.id ?? `local-${Date.now()}`,
        nome: nomePrincipal,
        nomeFantasia: fantasia,
        documentoLoja: documentoLoja.trim() || undefined,
        telefoneLoja: telefoneLoja.trim() || undefined,
        email: emailOperador.trim() || 'operador@local',
        fotoUrl: null,
        provedor: 'LOCAL',
        criadoEm: usuario?.criadoEm ?? nowISO(),
      };

      await AppSettingsService.setAuthUser(perfilLocal);
      await upsertConfig('nome_fantasia', fantasia);
      if (documentoLoja.trim()) {
        await upsertConfig('documento_empresa', documentoLoja.trim());
      }

      setUsuario(perfilLocal);
      Alert.alert(
        'Dados Salvos!',
        'O nome e os dados do seu negócio já foram atualizados no app e nos comprovantes.',
      );
    } catch (err: any) {
      Alert.alert('Erro ao salvar', err.message ?? String(err));
    } finally {
      setSalvando(false);
    }
  };

  const handleToggleBiometria = async (novoValor: boolean) => {
    if (novoValor) {
      const disp = await verificarDisponibilidadeBiometria();
      if (!disp.moduloNativoAtivo) {
        Alert.alert(
          'Build Nativa Necessária',
          'O bloqueio biométrico exige o binário nativo compilado (Development/Production Build).',
        );
        return;
      }
      if (!disp.possuiCredencialCadastrada) {
        Alert.alert(
          'Sem Bloqueio no Aparelho',
          'Cadastre uma impressão digital, rosto ou PIN nas Configurações do Android antes de ativar esta proteção.',
        );
        return;
      }
      const ok = await autenticarOperadorLocal(
        'Confirme sua biometria ou PIN para ativar o bloqueio',
        { exigirCredencial: true },
      );
      if (!ok) return;
    } else {
      const ok = await autenticarOperadorLocal('Confirme sua identidade para desativar o bloqueio');
      if (!ok) return;
    }

    const atualizado: SecurityPreferences = { ...secPrefs, biometriaAtiva: novoValor };
    setSecPrefs(atualizado);
    await AppSettingsService.setSecurityPrefs(atualizado);
  };

  const handleToggleCapturaTela = async (novoValor: boolean) => {
    const atualizado: SecurityPreferences = { ...secPrefs, protegerCapturaTela: novoValor };
    setSecPrefs(atualizado);
    await AppSettingsService.setSecurityPrefs(atualizado);
  };

  const handleLimparIdentificacao = () => {
    Alert.alert(
      'Remover Identificação',
      'Deseja limpar os dados de identificação do operador? Seus produtos, registros de vendas e livro-caixa permanecerão intactos no aparelho.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Limpar',
          style: 'destructive',
          onPress: async () => {
            const autorizado = await autenticarOperadorLocal(
              'Confirme sua identidade para limpar os dados da loja',
            );
            if (!autorizado) return;
            await AppSettingsService.setAuthUser(null);
            setUsuario(null);
            setNomeFantasia('');
            setNomeOperador('');
            setDocumentoLoja('');
            setTelefoneLoja('');
            setEmailOperador('');
          },
        },
      ],
    );
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <ScreenHeader
        title="Meu Negócio"
        onBack={() => router.back()}
        noBorder
      />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={[styles.scrollContent, { paddingBottom: bottomInset + 28 }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Formulário do Negócio */}
          <View
            style={[
              styles.formCard,
              { backgroundColor: colors.card, borderColor: colors.border },
              Shadows.card,
            ]}
          >
            <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
              Nome da loja ou negócio *
            </Text>
            <TextInput
              style={[
                styles.input,
                {
                  color: colors.text,
                  backgroundColor: colors.backgroundElement,
                  borderColor: colors.border,
                },
              ]}
              placeholder="Ex: Salão da Ana, Mercadinho Central..."
              placeholderTextColor={colors.textMuted}
              value={nomeFantasia}
              onChangeText={setNomeFantasia}
            />

            <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
              Seu Nome
            </Text>
            <TextInput
              style={[
                styles.input,
                {
                  color: colors.text,
                  backgroundColor: colors.backgroundElement,
                  borderColor: colors.border,
                },
              ]}
              placeholder="Ex: Marina Oliveira"
              placeholderTextColor={colors.textMuted}
              value={nomeOperador}
              onChangeText={setNomeOperador}
            />

            <DocumentInput
              label="CNPJ ou CPF do Negócio (Opcional)"
              value={documentoLoja}
              onChangeDocument={(_l, fmt) => setDocumentoLoja(fmt)}
            />

            <PhoneInput
              label="WhatsApp Comercial (Opcional)"
              value={telefoneLoja}
              onChangePhone={(_l, fmt) => setTelefoneLoja(fmt)}
            />

            <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
              E-mail de Contato (Opcional)
            </Text>
            <TextInput
              style={[
                styles.input,
                {
                  color: colors.text,
                  backgroundColor: colors.backgroundElement,
                  borderColor: colors.border,
                },
              ]}
              placeholder="contato@sualoja.com.br"
              placeholderTextColor={colors.textMuted}
              value={emailOperador}
              onChangeText={setEmailOperador}
              keyboardType="email-address"
              autoCapitalize="none"
            />

            <View style={{ gap: 10, marginTop: 4 }}>
              <AppButton
                title="Salvar Dados"
                onPress={handleSalvarEstabelecimento}
                loading={salvando}
                variant="primary"
                size="lg"
              />

              {usuario ? (
                <AppButton
                  title="Limpar Dados da Loja"
                  onPress={handleLimparIdentificacao}
                  variant="ghost"
                  size="sm"
                />
              ) : null}
            </View>
          </View>

          {/* Aparência e Proteção */}
          <View
            style={[
              styles.formCard,
              { backgroundColor: colors.card, borderColor: colors.border },
              Shadows.card,
            ]}
          >
            <View style={styles.secSectionHeader}>
              <AppIcon name="cofre" size={18} color={colors.primary} accent={colors.accent} />
              <Text style={[styles.secSectionTitle, { color: colors.text }]}>
                Aparência & Segurança
              </Text>
            </View>

            <SelectInput
              label="Tema do aplicativo"
              value={themeMode}
              options={[
                { label: 'Claro', value: 'light' },
                { label: 'Escuro', value: 'dark' },
                { label: 'Automático (seguir o celular)', value: 'system' },
              ]}
              onSelect={(v) => setThemeMode(v as ThemePreference)}
            />

            <View style={[styles.switchRow, { borderBottomColor: colors.border }]}>
              <View style={styles.switchInfo}>
                <Text style={[styles.switchTitle, { color: colors.text }]}>
                  Pedir digital ou senha
                </Text>
                <Text style={[styles.switchDesc, { color: colors.textSecondary }]}>
                  Bloqueia o aplicativo ao abrir ou sair da tela.
                </Text>
              </View>
              <Switch
                value={secPrefs.biometriaAtiva}
                onValueChange={handleToggleBiometria}
                trackColor={{ false: colors.borderStrong, true: colors.primary }}
              />
            </View>

            <View style={[styles.switchRow, { borderBottomWidth: 0, paddingBottom: 0 }]}>
              <View style={styles.switchInfo}>
                <Text style={[styles.switchTitle, { color: colors.text }]}>
                  Bloquear print da tela
                </Text>
                <Text style={[styles.switchDesc, { color: colors.textSecondary }]}>
                  Esconde os valores ao trocar de aplicativo.
                </Text>
              </View>
              <Switch
                value={secPrefs.protegerCapturaTela}
                onValueChange={handleToggleCapturaTela}
                trackColor={{ false: colors.borderStrong, true: colors.primary }}
              />
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 4,
    gap: 14,
  },
  heroCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: Radius.xl,
    borderWidth: 1,
  },
  heroTitle: {
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  heroDesc: {
    fontSize: 12,
    lineHeight: 18,
    marginTop: 2,
  },
  formCard: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: 16,
  },
  fieldLabel: {
    fontSize: 12.5,
    fontWeight: '600',
    marginBottom: 6,
  },
  input: {
    borderWidth: 1,
    borderRadius: Radius.md,
    height: 48,
    paddingHorizontal: 14,
    fontSize: 15,
    marginBottom: 14,
  },
  secSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  secSectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 12,
  },
  switchInfo: {
    flex: 1,
  },
  switchTitle: {
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 3,
  },
  switchDesc: {
    fontSize: 12,
    lineHeight: 17,
  },
  cloudInfoCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: 14,
    borderRadius: Radius.lg,
    borderWidth: 1,
  },
  cloudTitle: {
    fontSize: 13,
    fontWeight: '800',
    marginBottom: 4,
  },
  cloudDesc: {
    fontSize: 12,
    lineHeight: 18,
  },
});
