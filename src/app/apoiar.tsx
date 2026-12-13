import React, { useMemo, useState } from 'react';
import {
  Alert,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import Svg, { Path } from 'react-native-svg';
import { Check, Copy, Heart, KeyRound, Share2 } from 'lucide-react-native';
import { Radius, Shadows, TabularNums } from '@/constants/theme';
import { useAppSafeArea } from '@/hooks/use-app-safe-area';
import { useAppTheme } from '@/hooks/use-app-theme';
import { ScreenHeader } from '@/components/ui/screen-header';
import { SelectInput } from '@/components/ui/select-input';
import { CurrencyInput } from '@/components/ui/masked-inputs';
import { AppButton } from '@/components/ui/app-button';
import { DEV_PIX_CONFIG, gerarPayloadPixBrCode } from '@/utils/pix';
import { gerarMatrizQrCode, gerarSvgPathQrCode } from '@/utils/qrcode';
import { copiarParaAreaTransferencia } from '@/utils/clipboard';
import { formatCentavosToBRL } from '@/utils/currency';

type ValorOpcao = '0' | '500' | '1500' | '3000' | '5000' | 'OUTRO';

export default function ApoiarScreen() {
  const router = useRouter();
  const { colors } = useAppTheme();
  const { bottomInset } = useAppSafeArea();

  const [opcaoValor, setOpcaoValor] = useState<ValorOpcao>('0');
  const [valorCustomCentavos, setValorCustomCentavos] = useState(2000);
  const [copiadoTipo, setCopiadoTipo] = useState<'brcode' | 'chave' | null>(null);

  const valorCentavos = useMemo(() => {
    if (opcaoValor === '0') return 0;
    if (opcaoValor === 'OUTRO') return valorCustomCentavos;
    return Number.parseInt(opcaoValor, 10) || 0;
  }, [opcaoValor, valorCustomCentavos]);

  const payloadPix = useMemo(
    () =>
      gerarPayloadPixBrCode(
        valorCentavos > 0 ? { valorCentavos } : undefined,
      ),
    [valorCentavos],
  );

  const qrSvg = useMemo(() => {
    const matriz = gerarMatrizQrCode(payloadPix);
    return gerarSvgPathQrCode(matriz, 4);
  }, [payloadPix]);

  const copiarCodigo = async (texto: string, tipo: 'brcode' | 'chave') => {
    try {
      const modo = await copiarParaAreaTransferencia(texto, 'Doação Pix — Micro ERP');
      if (modo === 'clipboard') {
        setCopiadoTipo(tipo);
        setTimeout(() => {
          setCopiadoTipo((atual) => (atual === tipo ? null : atual));
        }, 2500);
      }
    } catch (err: any) {
      Alert.alert('Não foi possível copiar', err?.message ?? String(err));
    }
  };

  const compartilharPix = async () => {
    try {
      await Share.share({
        title: 'Apoiar o Micro ERP via Pix',
        message: `Apoio voluntário ao Micro ERP (${DEV_PIX_CONFIG.titularExibicao})\n\nChave Pix Aleatória: ${DEV_PIX_CONFIG.chave}\n\nPix Copia e Cola:\n${payloadPix}`,
      });
    } catch {
      // usuário cancelou o compartilhamento
    }
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <ScreenHeader
        title="Apoiar o Projeto"
        subtitle="Contribuição voluntária via Pix"
        onBack={() => router.back()}
        noBorder
      />

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: bottomInset + 32 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Banner Acolhedor */}
        <View
          style={[
            styles.heroCard,
            { backgroundColor: colors.primarySoft, borderColor: colors.primaryBorder },
          ]}
        >
          <View style={[styles.heartCircle, { backgroundColor: colors.card }]}>
            <Heart size={22} color={colors.accent} fill={colors.accent} />
          </View>
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={[styles.heroTitle, { color: colors.text }]}>
              O Micro ERP ajudou seu negócio?
            </Text>
            <Text style={[styles.heroDesc, { color: colors.textSecondary }]}>
              Este aplicativo é gratuito, sem anúncios e sem mensalidade. Se quiser incentivar novas
              melhorias, você pode enviar qualquer valor por Pix.
            </Text>
          </View>
        </View>

        {/* Seletor de Valor + QR Code Pix */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.card, borderColor: colors.border },
            Shadows.card,
          ]}
        >
          <SelectInput
            label="Escolha o valor do apoio"
            leftIcon="financeiro"
            value={opcaoValor}
            options={[
              { label: 'Valor livre (escolher no app do banco)', value: '0' },
              { label: 'R$ 5,00 — Um café para o dev', value: '500' },
              { label: 'R$ 15,00 — Apoio ao projeto', value: '1500' },
              { label: 'R$ 30,00 — Incentivo à manutenção', value: '3000' },
              { label: 'R$ 50,00 — Parceiro do Micro ERP', value: '5000' },
              { label: 'Digitar outro valor', value: 'OUTRO' },
            ]}
            onSelect={(v) => setOpcaoValor(String(v) as ValorOpcao)}
          />

          {opcaoValor === 'OUTRO' ? (
            <CurrencyInput
              label="Qual valor você quer enviar?"
              centavos={valorCustomCentavos}
              onChangeCentavos={setValorCustomCentavos}
              large
            />
          ) : null}

          <View style={styles.qrSection}>
            <View style={styles.qrFrame}>
              <Svg
                width={208}
                height={208}
                viewBox={`0 0 ${qrSvg.size} ${qrSvg.size}`}
                accessibilityLabel="QR Code Pix para apoio ao desenvolvedor"
              >
                <Path d={qrSvg.path} fill="#06252B" />
              </Svg>
            </View>

            <Text style={[styles.qrCaption, TabularNums, { color: colors.text }]}>
              {valorCentavos > 0
                ? `QR Code pronto no valor de ${formatCentavosToBRL(valorCentavos)}`
                : 'QR Code de valor livre — escolha o valor no app do seu banco'}
            </Text>
            <Text style={[styles.qrRecipient, { color: colors.textSecondary }]}>
              Recebedor: {DEV_PIX_CONFIG.titularExibicao} · {DEV_PIX_CONFIG.cidadeEmv}
            </Text>
          </View>

          <AppButton
            title={copiadoTipo === 'brcode' ? 'Pix Copia e Cola Copiado!' : 'Copiar Pix Copia e Cola'}
            onPress={() => copiarCodigo(payloadPix, 'brcode')}
            variant="primary"
            size="lg"
            icon={
              copiadoTipo === 'brcode' ? (
                <Check size={17} color={colors.onPrimary} />
              ) : (
                <Copy size={17} color={colors.onPrimary} />
              )
            }
          />
        </View>

        {/* Chave Aleatória + Compartilhar */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.card, borderColor: colors.border },
            Shadows.card,
          ]}
        >
          <View style={styles.keyHeader}>
            <KeyRound size={16} color={colors.primary} />
            <Text style={[styles.keyTitle, { color: colors.text }]}>
              Chave Pix Aleatória
            </Text>
          </View>

          <View
            style={[
              styles.keyBox,
              { backgroundColor: colors.backgroundElement, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.keyValue, TabularNums, { color: colors.text }]} selectable>
              {DEV_PIX_CONFIG.chave}
            </Text>
          </View>

          <View style={styles.keyActions}>
            <AppButton
              title={copiadoTipo === 'chave' ? 'Chave Copiada!' : 'Copiar Chave'}
              onPress={() => copiarCodigo(DEV_PIX_CONFIG.chave, 'chave')}
              variant="outline"
              size="md"
              style={{ flex: 1 }}
              icon={
                copiadoTipo === 'chave' ? (
                  <Check size={15} color={colors.primary} />
                ) : (
                  <Copy size={15} color={colors.primary} />
                )
              }
            />
            <AppButton
              title="Enviar"
              onPress={compartilharPix}
              variant="outline"
              size="md"
              icon={<Share2 size={15} color={colors.primary} />}
            />
          </View>
        </View>

        <Text style={[styles.disclaimer, { color: colors.textMuted }]}>
          Contribuição 100% voluntária diretamente ao desenvolvedor. Todas as funções do aplicativo
          continuam totalmente gratuitas e liberadas.
        </Text>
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
    gap: 14,
  },
  heroCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: 16,
  },
  heartCircle: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTitle: {
    fontSize: 16,
    fontWeight: '800',
    marginBottom: 4,
  },
  heroDesc: {
    fontSize: 13,
    lineHeight: 19,
  },
  card: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: 16,
  },
  qrSection: {
    alignItems: 'center',
    marginTop: 6,
    marginBottom: 16,
  },
  qrFrame: {
    backgroundColor: '#FFFFFF',
    padding: 12,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: '#DAE5E7',
    marginBottom: 12,
  },
  qrCaption: {
    fontSize: 13.5,
    fontWeight: '800',
    textAlign: 'center',
  },
  qrRecipient: {
    fontSize: 12,
    marginTop: 3,
    textAlign: 'center',
  },
  keyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  keyTitle: {
    fontSize: 14,
    fontWeight: '800',
  },
  keyBox: {
    borderRadius: Radius.md,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  keyValue: {
    fontSize: 12.5,
    fontWeight: '700',
    textAlign: 'center',
  },
  keyActions: {
    flexDirection: 'row',
    gap: 10,
  },
  disclaimer: {
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
    paddingHorizontal: 10,
  },
});
