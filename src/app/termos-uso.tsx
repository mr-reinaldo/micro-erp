import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
} from 'react-native';
import { useRouter } from 'expo-router';
import { AppIcon } from '@/components/brand/AppIcon';
import { Radius, Shadows } from '@/constants/theme';
import { useAppSafeArea } from '@/hooks/use-app-safe-area';
import { useAppTheme } from '@/hooks/use-app-theme';
import { ScreenHeader } from '@/components/ui/screen-header';

export default function TermosUsoScreen() {
  const router = useRouter();
  const { colors } = useAppTheme();
  const { bottomInset } = useAppSafeArea();

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <ScreenHeader
        title="Termos & Privacidade"
        subtitle="Explicado de um jeito simples e transparente"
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
                Seus produtos, clientes, vendas e saldo do caixa ficam guardados apenas neste aparelho. Nós não temos acesso ao seu faturamento.
              </Text>
            </View>
          </View>
        </View>

        <Text style={[styles.sectionHeading, { color: colors.textSecondary }]}>
          1. Como o Aplicativo Funciona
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
              1.1. Livro de Registros (Sem Cobrança Automática)
            </Text>
          </View>
          <Text style={[styles.clauseBody, { color: colors.textSecondary }]}>
            O Micro ERP serve para você anotar e organizar vendas, estoque, fiado, contas e ordens de serviço. Ele não processa pagamentos, não conecta com bancos ou maquininhas e não emite nota fiscal.
          </Text>

          <View style={[styles.clauseRow, { marginTop: 14 }]}>
            <AppIcon name="backup" size={17} color={colors.primary} accent={colors.accent} />
            <Text style={[styles.clauseTitle, { color: colors.text }]}>
              1.2. Guarde Cópias de Segurança
            </Text>
          </View>
          <Text style={[styles.clauseBody, { color: colors.textSecondary }]}>
            Como os dados moram apenas no seu celular, se o aparelho quebrar ou for perdido sem uma cópia salva, não há como recuperá-los à distância. Use a opção “Salvar Cópia de Segurança” na aba Mais toda semana e guarde no seu Google Drive ou WhatsApp.
          </Text>
        </View>

        <Text style={[styles.sectionHeading, { color: colors.textSecondary }]}>
          2. Privacidade dos Seus Clientes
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
              2.1. Sem Anúncios nem Envio de Contatos
            </Text>
          </View>
          <Text style={[styles.clauseBody, { color: colors.textSecondary }]}>
            O aplicativo não exibe propagandas e nunca envia a lista de telefones ou compras dos seus clientes para servidores na internet.
          </Text>

          <View style={[styles.clauseRow, { marginTop: 14 }]}>
            <AppIcon name="consentimento" size={17} color={colors.success} accent={colors.accent} />
            <Text style={[styles.clauseTitle, { color: colors.text }]}>
              2.2. Ficha e Exclusão de Dados do Cliente
            </Text>
          </View>
          <Text style={[styles.clauseBody, { color: colors.textSecondary }]}>
            Em respeito à Lei Geral de Proteção de Dados (LGPD), se algum cliente pedir para ver o que você anotou dele ou pedir para apagar o nome e o telefone dele, basta abrir o cadastro desse cliente em Mais → Clientes e tocar nos botões de baixar ficha ou apagar dados pessoais.
          </Text>
        </View>

        <View style={styles.metaBox}>
          <Text style={[styles.metaText, { color: colors.textMuted }]}>
            Micro ERP Mobile · Versão 1.0.0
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
    fontSize: 14,
    fontWeight: '800',
  },
  clauseBody: {
    fontSize: 13,
    lineHeight: 20,
  },
  metaBox: {
    alignItems: 'center',
    marginTop: 8,
  },
  metaText: {
    fontSize: 12,
    fontWeight: '600',
  },
});
