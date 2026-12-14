import React, { useCallback, useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { BellRing, ChevronRight } from 'lucide-react-native';
import { useDatabase } from '@/database';
import { AppIcon } from '@/components/brand/AppIcon';
import type { IconName } from '@/components/brand/icons';
import { Radius, Shadows, TabularNums } from '@/constants/theme';
import { useAppSafeArea } from '@/hooks/use-app-safe-area';
import { useAppTheme } from '@/hooks/use-app-theme';
import { ScreenHeader } from '@/components/ui/screen-header';
import { SelectInput } from '@/components/ui/select-input';
import { AppButton } from '@/components/ui/app-button';
import { ScalePressable } from '@/components/ui/animated-primitives';
import {
  AppSettingsService,
  DEFAULT_NOTIFICATION_PREFS,
  type HorarioLembreteDiario,
  type NotificationPreferences,
} from '@/services/app-settings.service';
import {
  NotificationService,
  type AlertaOperacionalItem,
  type CategoriaAlerta,
} from '@/services/notification.service';

function iconePorCategoria(cat: CategoriaAlerta): IconName {
  switch (cat) {
    case 'CONTAS_PAGAR':
      return 'contas-pagar';
    case 'FIADO':
      return 'fiado';
    case 'ESTOQUE':
      return 'estoque-critico';
    case 'ORDENS_SERVICO':
      return 'ordem-servico';
    case 'MEI':
      return 'garantia';
    case 'BACKUP':
      return 'backup';
    case 'ATUALIZACAO':
      return 'notificacoes';
  }
}

export default function NotificacoesScreen() {
  const db = useDatabase();
  const router = useRouter();
  const { colors } = useAppTheme();
  const { bottomInset } = useAppSafeArea();

  const [prefs, setPrefs] = useState<NotificationPreferences>(DEFAULT_NOTIFICATION_PREFS);
  const [alertas, setAlertas] = useState<AlertaOperacionalItem[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [testando, setTestando] = useState(false);

  const recarregar = useCallback(async () => {
    try {
      const [prefsSalvas, listaAlertas] = await Promise.all([
        AppSettingsService.getNotificationPreferences(),
        NotificationService.coletarAlertasOperacionais(db),
      ]);
      setPrefs(prefsSalvas);
      setAlertas(listaAlertas);
    } finally {
      setCarregando(false);
    }
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      recarregar();
    }, [recarregar]),
  );

  const atualizarPreferencia = async (parcial: Partial<NotificationPreferences>) => {
    const novas: NotificationPreferences = { ...prefs, ...parcial };
    setPrefs(novas);
    await AppSettingsService.setNotificationPreferences(novas);
    const novaLista = await NotificationService.coletarAlertasOperacionais(db);
    setAlertas(novaLista);
    await NotificationService.sincronizarAgendamentosLocais(db);
  };

  const handleAlternarGeral = async (ativar: boolean) => {
    const res = await NotificationService.alternarLembretesCelular(ativar, db);
    if (!res.ok) {
      if (res.motivo === 'PERMISSAO_NEGADA') {
        Alert.alert(
          'Permissão Desativada',
          'Ative as notificações do Micro ERP nas Configurações do seu celular para receber os lembretes na tela.',
        );
      } else {
        Alert.alert(
          'Disponível na Versão Instalada',
          'Os avisos na barra do sistema funcionam no aplicativo Android compilado. A central de alertas abaixo já está ativa.',
        );
      }
      return;
    }
    const atualizadas = await AppSettingsService.getNotificationPreferences();
    setPrefs(atualizadas);
  };

  const handleTestarNotificacao = async () => {
    if (testando) return;
    try {
      setTestando(true);
      const ok = await NotificationService.enviarNotificacaoTeste();
      if (!ok) {
        Alert.alert(
          'Não foi possível enviar o alerta',
          'Verifique se as notificações do aplicativo estão permitidas nas Configurações do Android.',
        );
      }
    } finally {
      setTestando(false);
    }
  };

  const opcoesCategoria: {
    key: keyof Omit<NotificationPreferences, 'lembretesCelularAtivos' | 'horarioDiario'>;
    titulo: string;
    descricao: string;
  }[] = [
    {
      key: 'contasPagar',
      titulo: 'Contas a pagar',
      descricao: 'Avisa sobre contas vencendo hoje, amanhã ou atrasadas.',
    },
    {
      key: 'fiadoAtrasado',
      titulo: 'Caderneta de fiado',
      descricao: 'Lembra parcelas de clientes vencidas ou para cobrar hoje.',
    },
    {
      key: 'estoqueCritico',
      titulo: 'Produtos acabando',
      descricao: 'Avisa quando uma venda deixa o produto no estoque mínimo ou zerado.',
    },
    {
      key: 'ordensServicoParadas',
      titulo: 'Ordens de serviço abertas',
      descricao: 'Sinaliza orçamentos ou serviços parados há mais de 3 dias.',
    },
    {
      key: 'obrigacoesMei',
      titulo: 'Guia DAS mensal e limite do MEI',
      descricao: 'Lembra o boleto DAS todo dia 20 e avisa ao atingir 80% do teto anual.',
    },
    {
      key: 'backupSemanal',
      titulo: 'Cópia de segurança semanal',
      descricao: 'Lembrete às sextas-feiras para guardar backup no Drive ou WhatsApp.',
    },
    {
      key: 'atualizacoesApp',
      titulo: 'Novas versões do aplicativo',
      descricao: 'Avisa uma única vez quando sair atualização oficial com melhorias.',
    },
  ];

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <ScreenHeader
        title="Alertas e Lembretes"
        subtitle="Avisos locais sem internet e sem spam"
        onBack={() => router.back()}
        noBorder
      />

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: bottomInset + 32 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Seção 1: Central de Alertas de Hoje */}
        <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
          Alertas do Seu Negócio Agora {alertas.length > 0 ? `(${alertas.length})` : ''}
        </Text>

        {!carregando && alertas.length === 0 ? (
          <View
            style={[
              styles.allClearCard,
              { backgroundColor: colors.successSoft, borderColor: colors.successBorder },
            ]}
          >
            <View style={[styles.clearIconBox, { backgroundColor: colors.card }]}>
              <AppIcon name="confirmar" size={20} color={colors.success} accent={colors.success} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.clearTitle, { color: colors.text }]}>
                Tudo em dia por aqui!
              </Text>
              <Text style={[styles.clearDesc, { color: colors.textSecondary }]}>
                Nenhuma conta vencendo hoje, nenhum fiado atrasado e estoque dentro do esperado.
              </Text>
            </View>
          </View>
        ) : (
          <View style={styles.alertsStack}>
            {alertas.map((item) => {
              const corDestaque =
                item.nivel === 'danger'
                  ? colors.danger
                  : item.nivel === 'warning'
                  ? colors.warning
                  : colors.primary;
              const fundoIcone =
                item.nivel === 'danger'
                  ? colors.dangerSoft
                  : item.nivel === 'warning'
                  ? colors.warningSoft
                  : colors.primarySoft;
              const bordaCard =
                item.nivel === 'danger'
                  ? colors.dangerBorder
                  : item.nivel === 'warning'
                  ? colors.warningBorder
                  : colors.border;

              return (
                <ScalePressable
                  key={item.id}
                  activeScale={0.985}
                  onPress={() => router.push(item.rota as any)}
                  style={[
                    styles.alertCard,
                    { backgroundColor: colors.card, borderColor: bordaCard },
                    Shadows.card,
                  ]}
                >
                  <View style={[styles.alertIconWrap, { backgroundColor: fundoIcone }]}>
                    <AppIcon
                      name={iconePorCategoria(item.categoria)}
                      size={20}
                      color={corDestaque}
                      accent={corDestaque}
                    />
                  </View>

                  <View style={styles.alertBody}>
                    <Text style={[styles.alertTitle, TabularNums, { color: colors.text }]}>
                      {item.titulo}
                    </Text>
                    <Text style={[styles.alertDesc, TabularNums, { color: colors.textSecondary }]}>
                      {item.descricao}
                    </Text>
                    <View style={styles.alertActionRow}>
                      <Text style={[styles.alertActionText, { color: corDestaque }]}>
                        {item.acaoLabel}
                      </Text>
                      <ChevronRight size={14} color={corDestaque} />
                    </View>
                  </View>
                </ScalePressable>
              );
            })}
          </View>
        )}

        {/* Seção 2: Ativação e Horário no Celular */}
        <Text style={[styles.sectionTitle, { color: colors.textSecondary, marginTop: 4 }]}>
          Notificações na Tela do Celular
        </Text>

        <View
          style={[
            styles.card,
            { backgroundColor: colors.card, borderColor: colors.border },
            Shadows.card,
          ]}
        >
          <View style={styles.masterSwitchRow}>
            <View style={[styles.alertIconWrap, { backgroundColor: colors.primarySoft }]}>
              <AppIcon
                name="notificacoes"
                size={20}
                color={colors.primary}
                accent={colors.accent}
              />
            </View>
            <View style={styles.switchInfo}>
              <Text style={[styles.switchTitle, { color: colors.text }]}>
                Ativar lembretes no celular
              </Text>
              <Text style={[styles.switchDesc, { color: colors.textSecondary }]}>
                Funciona 100% offline no próprio aparelho, agrupando avisos para nunca incomodar.
              </Text>
            </View>
            <Switch
              value={prefs.lembretesCelularAtivos}
              onValueChange={handleAlternarGeral}
              trackColor={{ false: colors.borderStrong, true: colors.primary }}
            />
          </View>

          <View style={{ marginTop: 14 }}>
            <SelectInput
              label="Horário do resumo diário"
              leftIcon="vencimentos"
              value={prefs.horarioDiario}
              options={[
                { label: '07:30 — Logo cedo ao abrir o negócio', value: '07:30' },
                { label: '08:30 — Início da manhã (Recomendado)', value: '08:30' },
                { label: '09:30 — Meio da manhã', value: '09:30' },
                { label: '18:00 — Fechamento do dia', value: '18:00' },
              ]}
              onSelect={(val) =>
                atualizarPreferencia({ horarioDiario: String(val) as HorarioLembreteDiario })
              }
            />
          </View>

          {prefs.lembretesCelularAtivos ? (
            <AppButton
              title={testando ? 'Enviando...' : 'Enviar Notificação de Teste'}
              onPress={handleTestarNotificacao}
              loading={testando}
              variant="outline"
              size="md"
              icon={<BellRing size={15} color={colors.primary} />}
            />
          ) : null}
        </View>

        {/* Seção 3: O que monitorar */}
        <Text style={[styles.sectionTitle, { color: colors.textSecondary, marginTop: 4 }]}>
          Quais Avisos Acompanhar
        </Text>

        <View
          style={[
            styles.card,
            { backgroundColor: colors.card, borderColor: colors.border, paddingVertical: 8 },
            Shadows.card,
          ]}
        >
          {opcoesCategoria.map((item, index) => {
            const ultimo = index === opcoesCategoria.length - 1;
            return (
              <View
                key={item.key}
                style={[
                  styles.categoryRow,
                  {
                    borderBottomColor: colors.border,
                    borderBottomWidth: ultimo ? 0 : StyleSheet.hairlineWidth,
                  },
                ]}
              >
                <View style={styles.switchInfo}>
                  <Text style={[styles.switchTitle, { color: colors.text }]}>{item.titulo}</Text>
                  <Text style={[styles.switchDesc, { color: colors.textSecondary }]}>
                    {item.descricao}
                  </Text>
                </View>
                <Switch
                  value={prefs[item.key]}
                  onValueChange={(val) => atualizarPreferencia({ [item.key]: val })}
                  trackColor={{ false: colors.borderStrong, true: colors.primary }}
                />
              </View>
            );
          })}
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
    gap: 12,
  },
  sectionTitle: {
    fontSize: 12.5,
    fontWeight: '800',
    paddingHorizontal: 4,
  },
  allClearCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: 16,
  },
  clearIconBox: {
    width: 42,
    height: 42,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clearTitle: {
    fontSize: 15,
    fontWeight: '800',
    marginBottom: 2,
  },
  clearDesc: {
    fontSize: 12.5,
    lineHeight: 18,
  },
  alertsStack: {
    gap: 10,
  },
  alertCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: 14,
  },
  alertIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  alertBody: {
    flex: 1,
  },
  alertTitle: {
    fontSize: 14,
    fontWeight: '800',
    marginBottom: 3,
  },
  alertDesc: {
    fontSize: 12.5,
    lineHeight: 18,
  },
  alertActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginTop: 7,
  },
  alertActionText: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  card: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: 16,
  },
  masterSwitchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  categoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 11,
    gap: 12,
  },
  switchInfo: {
    flex: 1,
    paddingRight: 8,
  },
  switchTitle: {
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 2,
  },
  switchDesc: {
    fontSize: 12,
    lineHeight: 17,
  },
});
