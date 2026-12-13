import React, { useCallback, useState } from 'react';
import {
  Alert,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { ExternalLink } from 'lucide-react-native';
import { AppIcon } from '@/components/brand/AppIcon';
import { Radius, Shadows, TabularNums } from '@/constants/theme';
import { useAppSafeArea } from '@/hooks/use-app-safe-area';
import { useAppTheme } from '@/hooks/use-app-theme';
import { ScreenHeader } from '@/components/ui/screen-header';
import {
  AppSettingsService,
  TERMOS_USO_VERSAO_ATUAL,
  type TermosAceiteRegistro,
} from '@/services/app-settings.service';
import { formatDateTimeBR } from '@/utils/date';

const URL_PRIVACIDADE_WEB = 'https://mr-reinaldo.github.io/micro-erp/politica-privacidade.html';
const URL_TERMOS_WEB = 'https://mr-reinaldo.github.io/micro-erp/termos-de-uso.html';
const URL_REPOSITORIO = 'https://github.com/mr-reinaldo/micro-erp';

export default function TermosUsoScreen() {
  const router = useRouter();
  const { colors } = useAppTheme();
  const { bottomInset } = useAppSafeArea();
  const [aceite, setAceite] = useState<TermosAceiteRegistro | null>(null);

  useFocusEffect(
    useCallback(() => {
      let mounted = true;
      AppSettingsService.getTermosAceite().then((reg) => {
        if (mounted) setAceite(reg);
      });
      return () => {
        mounted = false;
      };
    }, []),
  );

  const abrirUrlExterna = async (url: string) => {
    try {
      await Linking.openURL(url);
    } catch {
      Alert.alert(
        'Não foi possível abrir o link',
        `Acesse pelo navegador:\n${url}`,
      );
    }
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <ScreenHeader
        title="Termos & Privacidade"
        subtitle="Direitos LGPD, isenções e licença aberta"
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
            styles.highlightCard,
            { backgroundColor: colors.primarySoft, borderColor: colors.primaryBorder },
          ]}
        >
          <View style={styles.highlightHeader}>
            <View style={[styles.iconCircle, { backgroundColor: colors.card }]}>
              <AppIcon name="privacidade" size={24} color={colors.primary} accent={colors.accent} />
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={[styles.highlightTitle, { color: colors.text }]}>
                Tudo Fica Só no Seu Celular
              </Text>
              <Text style={[styles.highlightDesc, { color: colors.textSecondary }]}>
                Software livre (Licença MIT) 100% offline. Seus produtos, clientes, vendas e saldo do caixa nunca são enviados para servidores ou terceiros.
              </Text>
            </View>
          </View>

          {aceite?.aceito ? (
            <View
              style={[
                styles.aceiteBanner,
                { backgroundColor: colors.successSoft, borderColor: colors.successBorder },
              ]}
            >
              <AppIcon name="consentimento" size={15} color={colors.success} accent={colors.accent} />
              <Text style={[styles.aceiteBannerText, TabularNums, { color: colors.success }]}>
                Aceite registrado neste aparelho em {formatDateTimeBR(aceite.aceitoEm)} · Versão{' '}
                {aceite.versao}
              </Text>
            </View>
          ) : null}
        </View>

        <Text style={[styles.sectionHeading, { color: colors.textSecondary }]}>
          1. Escopo e Isenções Legais
        </Text>

        <View
          style={[
            styles.clauseCard,
            { backgroundColor: colors.card, borderColor: colors.border },
            Shadows.card,
          ]}
        >
          <View style={styles.clauseRow}>
            <AppIcon name="painel" size={17} color={colors.primary} accent={colors.accent} />
            <Text style={[styles.clauseTitle, { color: colors.text }]}>
              1.1. Livro de Registros (Não Movimenta Dinheiro)
            </Text>
          </View>
          <Text style={[styles.clauseBody, { color: colors.textSecondary }]}>
            O Micro ERP atua exclusivamente como caderno digital particular para anotar vendas, estoque, fiado, contas e ordens de serviço. Não é instituição de pagamento nem agente financeiro, não processa cobranças e não se integra a bancos ou maquininhas.
          </Text>

          <View style={[styles.clauseRow, { marginTop: 14 }]}>
            <AppIcon name="financeiro" size={17} color={colors.primary} accent={colors.accent} />
            <Text style={[styles.clauseTitle, { color: colors.text }]}>
              1.2. Isenção Fiscal, Tributária e Contábil
            </Text>
          </View>
          <Text style={[styles.clauseBody, { color: colors.textSecondary }]}>
            O aplicativo não emite Nota Fiscal (NF-e, NFC-e, NFS-e) nem transmite declarações à Receita Federal. A tela Declaração do MEI e os relatórios em PDF mostram estimativas auxiliares com base apenas no que você lançou. Confira sempre seus números com um contador ou no Portal do Empreendedor antes de declarar a DASN-SIMEI.
          </Text>
        </View>

        <Text style={[styles.sectionHeading, { color: colors.textSecondary }]}>
          2. Privacidade e LGPD (Lei nº 13.709/2018)
        </Text>

        <View
          style={[
            styles.clauseCard,
            { backgroundColor: colors.card, borderColor: colors.border },
            Shadows.card,
          ]}
        >
          <View style={styles.clauseRow}>
            <AppIcon name="cofre" size={17} color={colors.success} accent={colors.accent} />
            <Text style={[styles.clauseTitle, { color: colors.text }]}>
              2.1. Você é o Controlador Único dos Dados
            </Text>
          </View>
          <Text style={[styles.clauseBody, { color: colors.textSecondary }]}>
            O aplicativo não possui servidores, anúncios nem rastreadores. Você (empreendedor/MEI) é o único Controlador dos dados dos clientes cadastrados neste celular; os autores e contribuidores open-source não acessam, não tratam e não armazenam suas informações. Caso ative a verificação opcional de atualizações, o aparelho consulta apenas o número da versão pública oficial, sem enviar nenhum dado seu.
          </Text>

          <View style={[styles.clauseRow, { marginTop: 14 }]}>
            <AppIcon name="consentimento" size={17} color={colors.success} accent={colors.accent} />
            <Text style={[styles.clauseTitle, { color: colors.text }]}>
              2.2. Portabilidade, Exclusão e WhatsApp
            </Text>
          </View>
          <Text style={[styles.clauseBody, { color: colors.textSecondary }]}>
            Se um cliente solicitar acesso ou exclusão (Art. 18 da LGPD), acesse Mais → Clientes para exportar a ficha completa em JSON ou anonimizar os dados pessoais. Ao tocar em cobranças via WhatsApp, você abre um aplicativo externo sujeito às regras daquele serviço.
          </Text>
        </View>

        <Text style={[styles.sectionHeading, { color: colors.textSecondary }]}>
          3. Criptografia, Backups e Licença Open-Source
        </Text>

        <View
          style={[
            styles.clauseCard,
            { backgroundColor: colors.card, borderColor: colors.border },
            Shadows.card,
          ]}
        >
          <View style={styles.clauseRow}>
            <AppIcon name="backup" size={17} color={colors.primary} accent={colors.accent} />
            <Text style={[styles.clauseTitle, { color: colors.text }]}>
              3.1. Criptografia Irreversível e Cópias de Segurança
            </Text>
          </View>
          <Text style={[styles.clauseBody, { color: colors.textSecondary }]}>
            O banco local é protegido por SQLCipher (AES-256) com chave isolada no cofre de hardware do aparelho (allowBackup=&quot;false&quot;). Desinstalar o app ou perder o aparelho sem backup apaga os dados permanentemente. Atenção: arquivos exportados manualmente (.json, .csv e .pdf) são salvos em formato legível para conferência — guarde-os em local seguro.
          </Text>

          <View style={[styles.clauseRow, { marginTop: 14 }]}>
            <AppIcon name="privacidade" size={17} color={colors.primary} accent={colors.accent} />
            <Text style={[styles.clauseTitle, { color: colors.text }]}>
              3.2. Licença MIT (&quot;Como Está&quot;) e Limite de Responsabilidade
            </Text>
          </View>
          <Text style={[styles.clauseBody, { color: colors.textSecondary }]}>
            Este aplicativo é software livre sob Licença MIT, fornecido gratuitamente &quot;NO ESTADO EM QUE SE ENCONTRA&quot; (AS IS), sem garantias de qualquer espécie. Os autores e contribuidores não respondem por lucros cessantes, perda de dados sem backup ou divergências fiscais decorrentes do uso.
          </Text>
        </View>

        <Text style={[styles.sectionHeading, { color: colors.textSecondary }]}>
          4. Documentação Pública Online
        </Text>

        <View
          style={[
            styles.linksCard,
            { backgroundColor: colors.card, borderColor: colors.border },
            Shadows.card,
          ]}
        >
          <TouchableOpacity
            style={[styles.linkRow, { borderBottomColor: colors.border, borderBottomWidth: StyleSheet.hairlineWidth }]}
            activeOpacity={0.75}
            onPress={() => abrirUrlExterna(URL_PRIVACIDADE_WEB)}
          >
            <Text style={[styles.linkText, { color: colors.primary }]}>
              Política de Privacidade (Web)
            </Text>
            <ExternalLink size={16} color={colors.textMuted} />
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.linkRow, { borderBottomColor: colors.border, borderBottomWidth: StyleSheet.hairlineWidth }]}
            activeOpacity={0.75}
            onPress={() => abrirUrlExterna(URL_TERMOS_WEB)}
          >
            <Text style={[styles.linkText, { color: colors.primary }]}>
              Termos de Uso e Aviso Legal (Web)
            </Text>
            <ExternalLink size={16} color={colors.textMuted} />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.linkRow}
            activeOpacity={0.75}
            onPress={() => abrirUrlExterna(URL_REPOSITORIO)}
          >
            <Text style={[styles.linkText, { color: colors.primary }]}>
              Código-Fonte Open-Source (GitHub)
            </Text>
            <ExternalLink size={16} color={colors.textMuted} />
          </TouchableOpacity>
        </View>

        <View style={styles.metaBox}>
          <Text style={[styles.metaText, { color: colors.textMuted }]}>
            Micro ERP Mobile · Versão {TERMOS_USO_VERSAO_ATUAL} · Licença MIT
          </Text>
        </View>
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
  highlightCard: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: 16,
    marginBottom: 18,
  },
  highlightHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  highlightTitle: {
    fontSize: 16,
    fontWeight: '800',
    marginBottom: 4,
  },
  highlightDesc: {
    fontSize: 13,
    lineHeight: 19,
  },
  aceiteBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  aceiteBannerText: {
    flex: 1,
    fontSize: 11.5,
    fontWeight: '700',
    lineHeight: 16,
  },
  sectionHeading: {
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginBottom: 8,
    marginTop: 4,
    marginLeft: 2,
  },
  clauseCard: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: 16,
    marginBottom: 16,
  },
  clauseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  clauseTitle: {
    flex: 1,
    fontSize: 14,
    fontWeight: '800',
  },
  clauseBody: {
    fontSize: 13,
    lineHeight: 20,
  },
  linksCard: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    overflow: 'hidden',
    marginBottom: 16,
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  linkText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  metaBox: {
    alignItems: 'center',
    marginTop: 4,
  },
  metaText: {
    fontSize: 12,
    fontWeight: '600',
  },
});
