import React, { useMemo } from 'react';
import {
  Alert,
  Linking,
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import { useRouter } from 'expo-router';
import { ChevronRight, ExternalLink } from 'lucide-react-native';
import { useSQLite } from '@/database';
import { Logo } from '@/components/brand/Logo';
import { AppIcon } from '@/components/brand/AppIcon';
import type { IconName } from '@/components/brand/icons';
import { Radius, Shadows } from '@/constants/theme';
import { useAppSafeArea } from '@/hooks/use-app-safe-area';
import { useAppTheme } from '@/hooks/use-app-theme';
import { ScreenHeader } from '@/components/ui/screen-header';
import { obterVersaoInstalada } from '@/services/update.service';

const PILARES: { icon: IconName; titulo: string; descricao: string }[] = [
  {
    icon: 'offline',
    titulo: 'Funciona sem Internet',
    descricao:
      'Anote vendas no balcão, consulte preços e registre gastos na hora, mesmo sem sinal de Wi-Fi ou 4G.',
  },
  {
    icon: 'cofre',
    titulo: 'Livro de Registros Protegido',
    descricao:
      'O app não movimenta dinheiro nem cobra cartões: ele guarda suas anotações trancadas neste celular.',
  },
  {
    icon: 'financeiro',
    titulo: 'Lucro Limpo sem Erro de Conta',
    descricao:
      'Calcula automaticamente o troco, o desconto da maquininha e quanto sobra de lucro em cada venda.',
  },
  {
    icon: 'kardex',
    titulo: 'Estoque e Caderneta em Dia',
    descricao:
      'Avisa quando um produto está acabando e mostra quem precisa pagar no fiado com atalho para cobrar no Zap.',
  },
  {
    icon: 'backup',
    titulo: 'Cópia de Segurança e Planilhas',
    descricao:
      'Salve cópias no seu Google Drive ou WhatsApp para nunca perder nada e abra suas vendas no Excel quando quiser.',
  },
];

export default function SobreAppScreen() {
  const router = useRouter();
  const sqlite = useSQLite();
  const { isDark, colors } = useAppTheme();
  const { bottomInset } = useAppSafeArea();
  const versaoApp = obterVersaoInstalada();

  const runtimeSecurity = useMemo(() => {
    try {
      const cipher = sqlite.getFirstSync<{ cipher_version: string }>('PRAGMA cipher_version;');
      const sqliteVer = sqlite.getFirstSync<{ sqlite_version: string }>('PRAGMA sqlite_version;');
      return {
        cipherVersion: cipher?.cipher_version ?? null,
        sqliteVersion: sqliteVer?.sqlite_version ?? null,
      };
    } catch {
      return { cipherVersion: null, sqliteVersion: null };
    }
  }, [sqlite]);

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <ScreenHeader
        title="Sobre o Aplicativo"
        subtitle="Feito para facilitar o dia a dia do MEI"
        onBack={() => router.back()}
        noBorder
      />

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: bottomInset + 32 }]}
        showsVerticalScrollIndicator={false}
      >
        <View
          style={[
            styles.bannerCard,
            { backgroundColor: colors.card, borderColor: colors.border },
            Shadows.card,
          ]}
        >
          <Logo variant="tile" height={68} />
          <Logo
            variant="wordmark"
            mode={isDark ? 'dark' : 'light'}
            height={28}
            style={{ marginTop: 14 }}
          />
          <Text style={[styles.appBadge, { color: colors.primary }]}>
            Versão {versaoApp} · Código Aberto (Licença MIT)
          </Text>

          <View
            style={[
              styles.cipherBadge,
              {
                backgroundColor: runtimeSecurity.cipherVersion
                  ? colors.successSoft
                  : colors.backgroundElement,
                borderColor: runtimeSecurity.cipherVersion
                  ? colors.successBorder
                  : colors.border,
              },
            ]}
          >
            <AppIcon
              name="cofre"
              size={14}
              color={runtimeSecurity.cipherVersion ? colors.success : colors.textSecondary}
              accent={colors.accent}
            />
            <Text
              style={[
                styles.cipherBadgeText,
                { color: runtimeSecurity.cipherVersion ? colors.success : colors.textSecondary },
              ]}
            >
              {runtimeSecurity.cipherVersion
                ? 'Dados protegidos com criptografia neste celular'
                : 'Salvo na memória deste celular'}
            </Text>
          </View>

          <Text style={[styles.appSummary, { color: colors.textSecondary }]}>
            O Micro ERP funciona como o seu caderno de controle moderno: simples de ler, rápido no balcão e 100% guardado com você.
          </Text>
        </View>

        <Text style={[styles.sectionHeading, { color: colors.textSecondary }]}>
          Como o App Ajuda Você
        </Text>

        {PILARES.map((p) => (
          <View
            key={p.titulo}
            style={[
              styles.pilarCard,
              { backgroundColor: colors.card, borderColor: colors.border },
              Shadows.card,
            ]}
          >
            <View style={[styles.pilarIconBox, { backgroundColor: colors.primarySoft }]}>
              <AppIcon name={p.icon} size={22} color={colors.primary} accent={colors.accent} />
            </View>
            <View style={styles.pilarInfo}>
              <Text style={[styles.pilarTitle, { color: colors.text }]}>{p.titulo}</Text>
              <Text style={[styles.pilarDesc, { color: colors.textSecondary }]}>
                {p.descricao}
              </Text>
            </View>
          </View>
        ))}

        <TouchableOpacity
          style={[
            styles.termsRow,
            { backgroundColor: colors.card, borderColor: colors.border },
            Shadows.card,
          ]}
          activeOpacity={0.75}
          onPress={() => router.push('/termos-uso')}
        >
          <View style={[styles.pilarIconBox, { backgroundColor: colors.successSoft }]}>
            <AppIcon name="privacidade" size={20} color={colors.success} accent={colors.accent} />
          </View>
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={[styles.pilarTitle, { color: colors.text, marginBottom: 2 }]}>
              Termos de Uso & Privacidade
            </Text>
            <Text style={[styles.pilarDesc, { color: colors.textSecondary }]}>
              Direitos LGPD, isenção fiscal e licença open-source
            </Text>
          </View>
          <ChevronRight size={18} color={colors.textMuted} />
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.termsRow,
            { backgroundColor: colors.card, borderColor: colors.border, marginTop: 10 },
            Shadows.card,
          ]}
          activeOpacity={0.75}
          onPress={() => router.push('/atualizacoes')}
        >
          <View style={[styles.pilarIconBox, { backgroundColor: colors.primarySoft }]}>
            <AppIcon name="backup" size={20} color={colors.primary} accent={colors.accent} />
          </View>
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={[styles.pilarTitle, { color: colors.text, marginBottom: 2 }]}>
              Verificar Atualizações
            </Text>
            <Text style={[styles.pilarDesc, { color: colors.textSecondary }]}>
              Conferir se há nova versão oficial disponível
            </Text>
          </View>
          <ChevronRight size={18} color={colors.textMuted} />
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.termsRow,
            { backgroundColor: colors.card, borderColor: colors.border, marginTop: 10 },
            Shadows.card,
          ]}
          activeOpacity={0.75}
          onPress={() => router.push('/apoiar')}
        >
          <View style={[styles.pilarIconBox, { backgroundColor: colors.warningSoft }]}>
            <AppIcon name="financeiro" size={20} color={colors.accent} accent={colors.accent} />
          </View>
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={[styles.pilarTitle, { color: colors.text, marginBottom: 2 }]}>
              Apoiar o Desenvolvedor (Pix)
            </Text>
            <Text style={[styles.pilarDesc, { color: colors.textSecondary }]}>
              Contribuição voluntária para manter o projeto ativo
            </Text>
          </View>
          <ChevronRight size={18} color={colors.textMuted} />
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.termsRow,
            { backgroundColor: colors.card, borderColor: colors.border, marginTop: 10 },
            Shadows.card,
          ]}
          activeOpacity={0.75}
          onPress={() => {
            const url = 'https://github.com/mr-reinaldo/micro-erp';
            Linking.openURL(url).catch(() => {
              Alert.alert('Código-Fonte', `Acesse pelo navegador:\n${url}`);
            });
          }}
        >
          <View style={[styles.pilarIconBox, { backgroundColor: colors.primarySoft }]}>
            <AppIcon name="cofre" size={20} color={colors.primary} accent={colors.accent} />
          </View>
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={[styles.pilarTitle, { color: colors.text, marginBottom: 2 }]}>
              Repositório Open-Source (GitHub)
            </Text>
            <Text style={[styles.pilarDesc, { color: colors.textSecondary }]}>
              Código auditável, documentação e releases oficiais
            </Text>
          </View>
          <ExternalLink size={17} color={colors.textMuted} />
        </TouchableOpacity>
      </ScrollView>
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
  },
  bannerCard: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: 22,
    alignItems: 'center',
    marginBottom: 20,
  },
  appBadge: {
    fontSize: 12,
    fontWeight: '800',
    marginTop: 6,
    marginBottom: 8,
  },
  cipherBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: Radius.pill,
    borderWidth: 1,
    marginBottom: 12,
  },
  cipherBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  appSummary: {
    fontSize: 13,
    lineHeight: 20,
    textAlign: 'center',
    fontWeight: '500',
  },
  sectionHeading: {
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginBottom: 10,
    marginLeft: 2,
  },
  pilarCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: 14,
    marginBottom: 10,
  },
  pilarIconBox: {
    width: 42,
    height: 42,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pilarInfo: {
    flex: 1,
    marginLeft: 12,
  },
  pilarTitle: {
    fontSize: 14,
    fontWeight: '800',
    marginBottom: 3,
  },
  pilarDesc: {
    fontSize: 12,
    lineHeight: 18,
  },
  termsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: 14,
    marginTop: 4,
  },
});
