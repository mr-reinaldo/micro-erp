import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  useColorScheme,
  Alert,
} from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import {
  Users,
  Tag,
  CreditCard,
  Truck,
  ShieldCheck,
  ChevronRight,
  Database,
} from 'lucide-react-native';
import { useDatabase } from '@/database';
import { ClienteRepository } from '@/repositories/cliente.repository';
import { CategoriaRepository } from '@/repositories/categoria.repository';
import { MeioPagamentoRepository } from '@/repositories/meio-pagamento.repository';
import { fornecedores } from '@/database/schema';
import { isNull } from 'drizzle-orm';
import { Colors, Shadows } from '@/constants/theme';
import { useAppSafeArea } from '@/hooks/use-app-safe-area';

export default function GestaoHubScreen() {
  const db = useDatabase();
  const router = useRouter();
  const scheme = useColorScheme();
  const colors = Colors[scheme === 'dark' ? 'dark' : 'light'];
  const { topInset } = useAppSafeArea();

  const [totalClientes, setTotalClientes] = useState(0);
  const [totalCategorias, setTotalCategorias] = useState(0);
  const [totalPagamentos, setTotalPagamentos] = useState(0);
  const [totalFornecedores, setTotalFornecedores] = useState(0);

  const carregarTotais = useCallback(async () => {
    try {
      const cliRepo = new ClienteRepository(db);
      const catRepo = new CategoriaRepository(db);
      const meioRepo = new MeioPagamentoRepository(db);

      const [clis, cats, meios, forns] = await Promise.all([
        cliRepo.listar(),
        catRepo.listar(),
        meioRepo.listar(false),
        db.select().from(fornecedores).where(isNull(fornecedores.deletedAt)),
      ]);

      setTotalClientes(clis.length);
      setTotalCategorias(cats.length);
      setTotalPagamentos(meios.length);
      setTotalFornecedores(forns.length);
    } catch (err) {
      console.error('[GestaoHub] Erro ao carregar contadores:', err);
    }
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      carregarTotais();
    }, [carregarTotais])
  );

  const mostrarInfoSeguranca = () => {
    Alert.alert(
      'Armazenamento Seguro',
      'Todos os seus cadastros, vendas e extratos de caixa são armazenados de forma segura e privada, direto na memória do seu celular. O aplicativo funciona 100% offline.',
      [{ text: 'Entendido' }]
    );
  };

  return (
    <View style={[styles.rootContainer, { backgroundColor: colors.background, paddingTop: topInset }]}>
      {/* Header Fixo: Protege a barra de notificações contra sobreposição durante o scroll */}
      <View style={[styles.fixedHeader, { backgroundColor: colors.background, borderBottomColor: colors.border }]}>
        <Text style={[styles.screenTitle, { color: colors.text }]}>Mais Opções</Text>
        <Text style={[styles.screenSubtitle, { color: colors.textSecondary }]}>
          Cadastros e preferências do estabelecimento
        </Text>
      </View>

      <ScrollView
        style={styles.scrollArea}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Seção 1: Cadastros do Negócio */}
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Cadastros</Text>
        <View
          style={[
            styles.groupCard,
            { backgroundColor: colors.card, borderColor: colors.border },
            Shadows.card,
          ]}
        >
          <TouchableOpacity
            style={styles.navRow}
            activeOpacity={0.7}
            onPress={() => router.push('/clientes')}
          >
            <View style={[styles.navIconBox, { backgroundColor: '#E0F2FE' }]}>
              <Users size={20} color="#0284C7" strokeWidth={2} />
            </View>
            <View style={styles.navInfo}>
              <Text style={[styles.navTitle, { color: colors.text }]}>Clientes</Text>
              <Text style={[styles.navDesc, { color: colors.textSecondary }]}>
                {totalClientes} {totalClientes === 1 ? 'cliente' : 'clientes'} · CRM e fiado
              </Text>
            </View>
            <ChevronRight size={18} color={colors.textSecondary} />
          </TouchableOpacity>

          <View style={[styles.rowDivider, { backgroundColor: colors.border }]} />

          <TouchableOpacity
            style={styles.navRow}
            activeOpacity={0.7}
            onPress={() => router.push('/categorias')}
          >
            <View style={[styles.navIconBox, { backgroundColor: '#DCFCE7' }]}>
              <Tag size={20} color="#16A34A" strokeWidth={2} />
            </View>
            <View style={styles.navInfo}>
              <Text style={[styles.navTitle, { color: colors.text }]}>Categorias</Text>
              <Text style={[styles.navDesc, { color: colors.textSecondary }]}>
                {totalCategorias} {totalCategorias === 1 ? 'categoria' : 'categorias'} cadastradas
              </Text>
            </View>
            <ChevronRight size={18} color={colors.textSecondary} />
          </TouchableOpacity>

          <View style={[styles.rowDivider, { backgroundColor: colors.border }]} />

          <TouchableOpacity
            style={styles.navRow}
            activeOpacity={0.7}
            onPress={() => router.push('/fornecedores')}
          >
            <View style={[styles.navIconBox, { backgroundColor: '#FEF3C7' }]}>
              <Truck size={20} color="#D97706" strokeWidth={2} />
            </View>
            <View style={styles.navInfo}>
              <Text style={[styles.navTitle, { color: colors.text }]}>Fornecedores</Text>
              <Text style={[styles.navDesc, { color: colors.textSecondary }]}>
                {totalFornecedores} {totalFornecedores === 1 ? 'fornecedor' : 'fornecedores'} para compras
              </Text>
            </View>
            <ChevronRight size={18} color={colors.textSecondary} />
          </TouchableOpacity>
        </View>

        {/* Seção 2: Pagamentos & Taxas */}
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Vendas & Financeiro</Text>
        <View
          style={[
            styles.groupCard,
            { backgroundColor: colors.card, borderColor: colors.border },
            Shadows.card,
          ]}
        >
          <TouchableOpacity
            style={styles.navRow}
            activeOpacity={0.7}
            onPress={() => router.push('/pagamentos')}
          >
            <View style={[styles.navIconBox, { backgroundColor: '#F3E8FF' }]}>
              <CreditCard size={20} color="#9333EA" strokeWidth={2} />
            </View>
            <View style={styles.navInfo}>
              <Text style={[styles.navTitle, { color: colors.text }]}>Formas de Pagamento</Text>
              <Text style={[styles.navDesc, { color: colors.textSecondary }]}>
                {totalPagamentos} formas configuradas · Taxas de maquininha
              </Text>
            </View>
            <ChevronRight size={18} color={colors.textSecondary} />
          </TouchableOpacity>
        </View>

        {/* Seção 3: Armazenamento e Privacidade */}
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Privacidade & Dados</Text>
        <View
          style={[
            styles.groupCard,
            { backgroundColor: colors.card, borderColor: colors.border },
            Shadows.card,
          ]}
        >
          <TouchableOpacity style={styles.navRow} activeOpacity={0.7} onPress={mostrarInfoSeguranca}>
            <View style={[styles.navIconBox, { backgroundColor: '#E0F2FE' }]}>
              <ShieldCheck size={20} color={colors.primary} strokeWidth={2} />
            </View>
            <View style={styles.navInfo}>
              <Text style={[styles.navTitle, { color: colors.text }]}>Segurança dos Dados</Text>
              <Text style={[styles.navDesc, { color: colors.textSecondary }]}>
                Armazenado com proteção local no dispositivo
              </Text>
            </View>
            <ChevronRight size={18} color={colors.textSecondary} />
          </TouchableOpacity>
        </View>

        {/* Rodapé sutil */}
        <View style={styles.footer}>
          <Database size={16} color={colors.textSecondary} />
          <Text style={[styles.footerText, { color: colors.textSecondary }]}>
            Seus dados estão protegidos e salvos exclusivamente neste aparelho.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  rootContainer: {
    flex: 1,
  },
  fixedHeader: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  screenTitle: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  screenSubtitle: {
    fontSize: 13,
    marginTop: 2,
  },
  scrollArea: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 36,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 8,
    marginTop: 6,
  },
  groupCard: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
    marginBottom: 16,
  },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  navIconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navInfo: {
    flex: 1,
    marginLeft: 14,
    paddingRight: 8,
  },
  navTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  navDesc: {
    fontSize: 12,
    marginTop: 2,
  },
  rowDivider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 68,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 18,
    paddingHorizontal: 20,
  },
  footerText: {
    fontSize: 12,
    textAlign: 'center',
    flexShrink: 1,
  },
});
