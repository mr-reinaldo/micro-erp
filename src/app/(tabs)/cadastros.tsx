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
  Lock,
} from 'lucide-react-native';
import { useDatabase } from '@/database';
import { ClienteRepository } from '@/repositories/cliente.repository';
import { CategoriaRepository } from '@/repositories/categoria.repository';
import { MeioPagamentoRepository } from '@/repositories/meio-pagamento.repository';
import { fornecedores } from '@/database/schema';
import { isNull } from 'drizzle-orm';
import { Logo } from '@/components/brand/Logo';
import { Colors } from '@/constants/theme';

export default function GestaoHubScreen() {
  const db = useDatabase();
  const router = useRouter();
  const scheme = useColorScheme();
  const colors = Colors[scheme === 'dark' ? 'dark' : 'light'];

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

  const verificarSeguranca = () => {
    Alert.alert(
      'Banco de Dados Protegido',
      'O Micro ERP utiliza SQLite cifrado com SQLCipher AES-256 bits. Seus dados cadastrais, movimentações de caixa e clientes estão protegidos localmente sem envio a servidores externos.',
      [{ text: 'OK' }]
    );
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}>
      {/* Banner / Header da Marca */}
      <View style={[styles.brandCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={styles.brandRow}>
          <Logo variant="horizontal" mode={scheme === 'dark' ? 'dark' : 'light'} height={30} />
          <View style={[styles.offlineBadge, { backgroundColor: '#DCFCE7' }]}>
            <ShieldCheck size={13} color="#16A34A" />
            <Text style={styles.offlineBadgeText}>100% Offline</Text>
          </View>
        </View>
        <Text style={[styles.brandSubtitle, { color: colors.textSecondary }]}>
          Gestão comercial completa para seu balcão com privacidade e dados criptografados.
        </Text>
      </View>

      {/* Seção 1: Cadastros Principais */}
      <Text style={[styles.sectionTitle, { color: colors.text }]}>Cadastros Principais</Text>
      <View style={[styles.groupCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <TouchableOpacity
          style={styles.navRow}
          activeOpacity={0.7}
          onPress={() => router.push('/clientes')}>
          <View style={[styles.iconCircle, { backgroundColor: '#E0F2FE' }]}>
            <Users size={20} color="#0284C7" />
          </View>
          <View style={styles.navInfo}>
            <Text style={[styles.navTitle, { color: colors.text }]}>Clientes</Text>
            <Text style={[styles.navSubtitle, { color: colors.textSecondary }]}>
              {totalClientes} {totalClientes === 1 ? 'cliente' : 'clientes'} • CRM, fiado e LGPD
            </Text>
          </View>
          <ChevronRight size={18} color={colors.textSecondary} />
        </TouchableOpacity>

        <View style={[styles.rowDivider, { backgroundColor: colors.border }]} />

        <TouchableOpacity
          style={styles.navRow}
          activeOpacity={0.7}
          onPress={() => router.push('/categorias')}>
          <View style={[styles.iconCircle, { backgroundColor: '#DCFCE7' }]}>
            <Tag size={20} color="#16A34A" />
          </View>
          <View style={styles.navInfo}>
            <Text style={[styles.navTitle, { color: colors.text }]}>Categorias</Text>
            <Text style={[styles.navSubtitle, { color: colors.textSecondary }]}>
              {totalCategorias} {totalCategorias === 1 ? 'categoria' : 'categorias'} • Produtos, serviços e despesas
            </Text>
          </View>
          <ChevronRight size={18} color={colors.textSecondary} />
        </TouchableOpacity>

        <View style={[styles.rowDivider, { backgroundColor: colors.border }]} />

        <TouchableOpacity
          style={styles.navRow}
          activeOpacity={0.7}
          onPress={() => router.push('/fornecedores')}>
          <View style={[styles.iconCircle, { backgroundColor: '#FEF3C7' }]}>
            <Truck size={20} color="#D97706" />
          </View>
          <View style={styles.navInfo}>
            <Text style={[styles.navTitle, { color: colors.text }]}>Fornecedores</Text>
            <Text style={[styles.navSubtitle, { color: colors.textSecondary }]}>
              {totalFornecedores} {totalFornecedores === 1 ? 'fornecedor' : 'fornecedores'} • Representantes e compras
            </Text>
          </View>
          <ChevronRight size={18} color={colors.textSecondary} />
        </TouchableOpacity>
      </View>

      {/* Seção 2: Financeiro & Configurações */}
      <Text style={[styles.sectionTitle, { color: colors.text, marginTop: 20 }]}>
        Regras & Meios de Pagamento
      </Text>
      <View style={[styles.groupCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <TouchableOpacity
          style={styles.navRow}
          activeOpacity={0.7}
          onPress={() => router.push('/pagamentos')}>
          <View style={[styles.iconCircle, { backgroundColor: '#F3E8FF' }]}>
            <CreditCard size={20} color="#9333EA" />
          </View>
          <View style={styles.navInfo}>
            <Text style={[styles.navTitle, { color: colors.text }]}>Formas de Pagamento</Text>
            <Text style={[styles.navSubtitle, { color: colors.textSecondary }]}>
              {totalPagamentos} formas cadastradas • Taxas da maquininha e liquidação
            </Text>
          </View>
          <ChevronRight size={18} color={colors.textSecondary} />
        </TouchableOpacity>
      </View>

      {/* Seção 3: Segurança */}
      <Text style={[styles.sectionTitle, { color: colors.text, marginTop: 20 }]}>
        Segurança & Armazenamento
      </Text>
      <View style={[styles.groupCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <TouchableOpacity
          style={styles.navRow}
          activeOpacity={0.7}
          onPress={verificarSeguranca}>
          <View style={[styles.iconCircle, { backgroundColor: '#F0FDF4' }]}>
            <Lock size={20} color="#15803D" />
          </View>
          <View style={styles.navInfo}>
            <Text style={[styles.navTitle, { color: colors.text }]}>Criptografia SQLCipher</Text>
            <Text style={[styles.navSubtitle, { color: colors.textSecondary }]}>
              AES-256 bits ativo • Chave segura no SecureStore
            </Text>
          </View>
          <ChevronRight size={18} color={colors.textSecondary} />
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 32,
  },
  brandCard: {
    padding: 18,
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 20,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  brandSubtitle: {
    fontSize: 13,
    lineHeight: 18,
  },
  offlineBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    gap: 4,
  },
  offlineBadgeText: {
    color: '#16A34A',
    fontSize: 11,
    fontWeight: '800',
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    marginBottom: 10,
    marginLeft: 4,
  },
  groupCard: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  iconCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  navInfo: {
    flex: 1,
    marginRight: 8,
  },
  navTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  navSubtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  rowDivider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 72,
  },
});
