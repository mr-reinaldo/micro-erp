import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  useColorScheme,
} from 'react-native';
import { Search, Users, ShieldCheck, Phone, CreditCard, Tag } from 'lucide-react-native';
import { useDatabase } from '@/database';
import { ClienteRepository } from '@/repositories/cliente.repository';
import type { Cliente } from '@/database/types';
import { formatDocument } from '@/utils/document';
import { formatPhone } from '@/utils/phone';
import { Colors } from '@/constants/theme';

export default function CadastrosScreen() {
  const db = useDatabase();
  const scheme = useColorScheme();
  const colors = Colors[scheme === 'dark' ? 'dark' : 'light'];

  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [busca, setBusca] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const carregarClientes = useCallback(async () => {
    try {
      const repo = new ClienteRepository(db);
      const lista = await repo.listar({ query: busca });
      setClientes(lista);
    } catch (err) {
      console.error('[Cadastros] Erro ao carregar clientes:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [db, busca]);

  useEffect(() => {
    carregarClientes();
  }, [carregarClientes]);

  const onRefresh = () => {
    setRefreshing(true);
    carregarClientes();
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Atalhos Rápidos */}
      <View style={styles.quickShortcuts}>
        <TouchableOpacity
          style={[styles.shortcutBtn, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Users size={18} color={colors.primary} />
          <Text style={[styles.shortcutText, { color: colors.text }]}>Clientes</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.shortcutBtn, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Tag size={18} color="#10B981" />
          <Text style={[styles.shortcutText, { color: colors.text }]}>Categorias</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.shortcutBtn, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <CreditCard size={18} color="#8B5CF6" />
          <Text style={[styles.shortcutText, { color: colors.text }]}>Pagamentos</Text>
        </TouchableOpacity>
      </View>

      {/* Busca */}
      <View style={[styles.searchBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Search size={18} color={colors.textSecondary} />
        <TextInput
          style={[styles.searchInput, { color: colors.text }]}
          placeholder="Buscar cliente por nome ou CPF..."
          placeholderTextColor={colors.textSecondary}
          value={busca}
          onChangeText={setBusca}
        />
      </View>

      {/* Lista de Clientes */}
      <Text style={[styles.listHeaderTitle, { color: colors.text }]}>Clientes Cadastrados</Text>

      {loading ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: 20 }} />
      ) : clientes.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Users size={36} color={colors.textSecondary} />
          <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
            Nenhum cliente encontrado.
          </Text>
        </View>
      ) : (
        <FlatList
          data={clientes}
          keyExtractor={(item) => String(item.id)}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
          }
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => (
            <View style={[styles.clientCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.clientTop}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.clientName, { color: colors.text }]} numberOfLines={1}>
                    {item.nome}
                  </Text>
                  {item.documento && (
                    <Text style={[styles.clientDoc, { color: colors.textSecondary }]}>
                      {formatDocument(item.documento)}
                    </Text>
                  )}
                </View>

                {item.consentimentoLgpdEm && (
                  <View style={styles.lgpdBadge}>
                    <ShieldCheck size={14} color="#16A34A" />
                    <Text style={styles.lgpdText}>LGPD</Text>
                  </View>
                )}
              </View>

              {item.telefone && (
                <View style={styles.phoneRow}>
                  <Phone size={14} color={colors.textSecondary} />
                  <Text style={[styles.phoneText, { color: colors.textSecondary }]}>
                    {formatPhone(item.telefone)}
                  </Text>
                </View>
              )}
            </View>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 16,
  },
  quickShortcuts: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 14,
  },
  shortcutBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    gap: 6,
  },
  shortcutText: {
    fontSize: 12,
    fontWeight: '600',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 14,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
  },
  listHeaderTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 12,
  },
  listContent: {
    gap: 10,
    paddingBottom: 24,
  },
  clientCard: {
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
  },
  clientTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  clientName: {
    fontSize: 15,
    fontWeight: '700',
  },
  clientDoc: {
    fontSize: 12,
    marginTop: 2,
  },
  lgpdBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    gap: 4,
  },
  lgpdText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#16A34A',
  },
  phoneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
  },
  phoneText: {
    fontSize: 13,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
  },
  emptyText: {
    fontSize: 14,
  },
});
