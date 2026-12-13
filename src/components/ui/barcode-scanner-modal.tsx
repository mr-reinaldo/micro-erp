import React, { useState, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  ActivityIndicator,
  TextInput,
} from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { X, Zap, ZapOff, Camera, AlertCircle, Barcode, Check } from 'lucide-react-native';
import { useAppSafeArea } from '@/hooks/use-app-safe-area';
import { useAppTheme } from '@/hooks/use-app-theme';
import type { Colors } from '@/constants/theme';
import { AppButton } from './app-button';

interface BarcodeScannerModalProps {
  visible: boolean;
  onClose: () => void;
  onScan: (codigo: string) => void;
  title?: string;
  subtitle?: string;
  feedbackMessage?: string | null;
}

// Verifica se o módulo nativo de câmera está compilado no binário do APK
const hasNativeCameraModule = !!requireOptionalNativeModule('ExpoCamera');

let ExpoCameraPkg: any = null;
if (hasNativeCameraModule) {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    ExpoCameraPkg = require('expo-camera');
  } catch (err) {
    console.warn('[BarcodeScannerModal] Não foi possível carregar expo-camera:', err);
  }
}

/**
 * Scanner utilizando o sensor físico de câmera nativo (CameraView de expo-camera)
 */
function NativeCameraScanner({
  onScan,
  fechar,
  title,
  subtitle,
  feedbackMessage,
  topInset,
  bottomInset,
  colors,
}: {
  onScan: (codigo: string) => void;
  fechar: () => void;
  title: string;
  subtitle: string;
  feedbackMessage?: string | null;
  topInset: number;
  bottomInset: number;
  colors: (typeof Colors)['light'] | (typeof Colors)['dark'];
}) {
  const [permission, requestPermission] = ExpoCameraPkg.useCameraPermissions();
  const [torch, setTorch] = useState(false);
  const isScanningBlocked = useRef(false);

  const handleBarcodeScanned = useCallback(
    (result: any) => {
      if (isScanningBlocked.current) return;
      if (!result.data) return;

      isScanningBlocked.current = true;
      const codigoLimpo = String(result.data).trim();
      onScan(codigoLimpo);

      setTimeout(() => {
        isScanningBlocked.current = false;
      }, 1200);
    },
    [onScan],
  );

  if (!permission) {
    return (
      <View style={styles.centerBox}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.permissionText}>Iniciando câmera...</Text>
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <View style={[styles.centerBox, { paddingTop: topInset, paddingBottom: bottomInset + 20 }]}>
        <View style={styles.permissionIconCircle}>
          <Camera size={40} color="#FFFFFF" />
        </View>
        <Text style={styles.permissionTitle}>Permissão da Câmera</Text>
        <Text style={styles.permissionDesc}>
          O Micro ERP precisa de acesso à câmera do seu dispositivo para ler códigos de barras de produtos instantaneamente.
        </Text>

        <View style={styles.permissionActions}>
          <AppButton
            title="Autorizar Câmera"
            onPress={requestPermission}
            variant="primary"
            size="lg"
          />
          <AppButton
            title="Voltar"
            onPress={fechar}
            variant="outline"
            size="md"
          />
        </View>
      </View>
    );
  }

  const CameraView = ExpoCameraPkg.CameraView;

  return (
    <View style={StyleSheet.absoluteFill}>
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        enableTorch={torch}
        barcodeScannerSettings={{
          barcodeTypes: [
            'ean13',
            'ean8',
            'code128',
            'code39',
            'upc_a',
            'upc_e',
            'qr',
          ],
        }}
        onBarcodeScanned={handleBarcodeScanned}
      />

      {/* Overlay com Máscara Escurecida e Mira Central */}
      <View style={styles.overlay}>
        {/* Top Bar com Título e Botões de Controle */}
        <View style={[styles.topBar, { paddingTop: topInset + 10 }]}>
          <TouchableOpacity
            style={styles.circleBtn}
            activeOpacity={0.75}
            onPress={fechar}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <X size={22} color="#FFFFFF" strokeWidth={2.4} />
          </TouchableOpacity>

          <View style={styles.titleBox}>
            <Text style={styles.topTitle}>{title}</Text>
            <Text style={styles.topSubtitle}>{subtitle}</Text>
          </View>

          <TouchableOpacity
            style={[styles.circleBtn, torch && { backgroundColor: '#F59E0B' }]}
            activeOpacity={0.75}
            onPress={() => setTorch((prev) => !prev)}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            {torch ? (
              <ZapOff size={20} color="#000000" strokeWidth={2.4} />
            ) : (
              <Zap size={20} color="#FFFFFF" strokeWidth={2.4} />
            )}
          </TouchableOpacity>
        </View>

        {/* Mira Central de Leitura (Retângulo de Foco EAN / Código de Barras) */}
        <View style={styles.scannerGuideContainer}>
          <View style={styles.reticleFrame}>
            <View style={[styles.corner, styles.cornerTL]} />
            <View style={[styles.corner, styles.cornerTR]} />
            <View style={[styles.corner, styles.cornerBL]} />
            <View style={[styles.corner, styles.cornerBR]} />
            <View style={styles.laserLine} />
          </View>
          <Text style={styles.guideInstruction}>
            Alinhe a linha vermelha sobre as barras do código
          </Text>
        </View>

        {/* Dica Inferior com Safe Area */}
        <View style={[styles.bottomHintBox, { paddingBottom: bottomInset + 16 }]}>
          {feedbackMessage ? (
            <View style={[styles.feedbackBanner, { backgroundColor: colors.danger }]}>
              <AlertCircle size={15} color="#FFFFFF" />
              <Text style={styles.feedbackText}>{feedbackMessage}</Text>
            </View>
          ) : null}
          <View style={styles.hintBadge}>
            <AlertCircle size={14} color="#94A3B8" />
            <Text style={styles.hintText}>
              Compatível com todos os códigos de barras e QR Code
            </Text>
          </View>
        </View>
      </View>
    </View>
  );
}

/**
 * Scanner alternativo quando a câmera física não estiver disponível
 */
function FallbackScanner({
  onScan,
  fechar,
  title,
  subtitle,
  feedbackMessage,
  topInset,
  bottomInset,
  colors,
}: {
  onScan: (codigo: string) => void;
  fechar: () => void;
  title: string;
  subtitle: string;
  feedbackMessage?: string | null;
  topInset: number;
  bottomInset: number;
  colors: (typeof Colors)['light'] | (typeof Colors)['dark'];
}) {
  const [codigoDigitado, setCodigoDigitado] = useState('');

  const confirmarDigitacao = () => {
    if (!codigoDigitado.trim()) return;
    onScan(codigoDigitado.trim());
  };

  const simularExemplo = (exemplo: string) => {
    onScan(exemplo);
  };

  return (
    <View style={[styles.overlay, { backgroundColor: '#0B0F19' }]}>
      {/* Top Bar */}
      <View style={[styles.topBar, { paddingTop: topInset + 10 }]}>
        <TouchableOpacity
          style={styles.circleBtn}
          activeOpacity={0.75}
          onPress={fechar}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <X size={22} color="#FFFFFF" strokeWidth={2.4} />
        </TouchableOpacity>

        <View style={styles.titleBox}>
          <Text style={styles.topTitle}>{title}</Text>
          <Text style={styles.topSubtitle}>{subtitle}</Text>
        </View>

        <View style={{ width: 44 }} />
      </View>

      {/* Mira Central */}
      <View style={styles.scannerGuideContainer}>
        <View style={[styles.reticleFrame, { backgroundColor: 'rgba(255, 255, 255, 0.04)' }]}>
          <View style={[styles.corner, styles.cornerTL]} />
          <View style={[styles.corner, styles.cornerTR]} />
          <View style={[styles.corner, styles.cornerBL]} />
          <View style={[styles.corner, styles.cornerBR]} />
          <View style={styles.laserLine} />
          <Barcode size={48} color="rgba(255,255,255,0.2)" />
        </View>

        <Text style={styles.guideInstruction}>
          Digite ou selecione um código de barras para testar
        </Text>
      </View>

      {/* Caixa de Entrada e Ações de Teste */}
      <View style={[styles.fallbackInputBox, { paddingBottom: bottomInset + 16 }]}>
        {feedbackMessage ? (
          <View style={[styles.feedbackBanner, { backgroundColor: colors.danger, marginBottom: 12 }]}>
            <AlertCircle size={15} color="#FFFFFF" />
            <Text style={styles.feedbackText}>{feedbackMessage}</Text>
          </View>
        ) : null}
        <View style={styles.fallbackInputRow}>
          <TextInput
            style={styles.fallbackInput}
            placeholder="Ex: 7891234567890"
            placeholderTextColor="#64748B"
            value={codigoDigitado}
            onChangeText={setCodigoDigitado}
            onSubmitEditing={confirmarDigitacao}
            returnKeyType="done"
            keyboardType="numeric"
            autoFocus
          />
          <TouchableOpacity
            style={[styles.fallbackSubmitBtn, { backgroundColor: colors.primary }]}
            activeOpacity={0.8}
            onPress={confirmarDigitacao}
          >
            <Check size={20} color="#FFFFFF" strokeWidth={2.5} />
          </TouchableOpacity>
        </View>

        <View style={styles.quickCodeRow}>
          <Text style={styles.quickCodeLabel}>Sugestões rápidas:</Text>
          <View style={styles.quickChipsWrap}>
            <TouchableOpacity
              style={styles.quickChip}
              activeOpacity={0.7}
              onPress={() => simularExemplo('7891000100103')}
            >
              <Text style={styles.quickChipText}>7891000100103</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.quickChip}
              activeOpacity={0.7}
              onPress={() => simularExemplo('7894900011517')}
            >
              <Text style={styles.quickChipText}>Coca-Cola (Exemplo)</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </View>
  );
}

export function BarcodeScannerModal({
  visible,
  onClose,
  onScan,
  title = 'Escanear Código de Barras',
  subtitle = 'Posicione a câmera sobre o código da embalagem',
  feedbackMessage,
}: BarcodeScannerModalProps) {
  const { colors } = useAppTheme();
  const { topInset, bottomInset } = useAppSafeArea();

  const fechar = () => {
    onClose();
  };

  const handleScan = (codigo: string) => {
    onScan(codigo);
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={fechar}
      statusBarTranslucent
    >
      <View style={[styles.container, { backgroundColor: '#000000' }]}>
        {hasNativeCameraModule && ExpoCameraPkg?.CameraView && ExpoCameraPkg?.useCameraPermissions ? (
          <NativeCameraScanner
            onScan={handleScan}
            fechar={fechar}
            title={title}
            subtitle={subtitle}
            feedbackMessage={feedbackMessage}
            topInset={topInset}
            bottomInset={bottomInset}
            colors={colors}
          />
        ) : (
          <FallbackScanner
            onScan={handleScan}
            fechar={fechar}
            title={title}
            subtitle={subtitle}
            feedbackMessage={feedbackMessage}
            topInset={topInset}
            bottomInset={bottomInset}
            colors={colors}
          />
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  permissionIconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#1E293B',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  permissionTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#FFFFFF',
    marginBottom: 10,
    textAlign: 'center',
  },
  permissionDesc: {
    fontSize: 14,
    color: '#94A3B8',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 24,
  },
  permissionActions: {
    width: '100%',
    gap: 10,
  },
  permissionText: {
    color: '#FFFFFF',
    marginTop: 12,
    fontSize: 14,
  },
  overlay: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'space-between',
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 14,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
  },
  titleBox: {
    flex: 1,
    alignItems: 'center',
    marginHorizontal: 12,
  },
  topTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
    textAlign: 'center',
  },
  topSubtitle: {
    fontSize: 12,
    color: '#CBD5E1',
    marginTop: 2,
    textAlign: 'center',
  },
  circleBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scannerGuideContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  reticleFrame: {
    width: 290,
    height: 180,
    borderRadius: 16,
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  corner: {
    position: 'absolute',
    width: 28,
    height: 28,
    borderColor: '#10B981',
  },
  cornerTL: {
    top: 0,
    left: 0,
    borderTopWidth: 4,
    borderLeftWidth: 4,
    borderTopLeftRadius: 16,
  },
  cornerTR: {
    top: 0,
    right: 0,
    borderTopWidth: 4,
    borderRightWidth: 4,
    borderTopRightRadius: 16,
  },
  cornerBL: {
    bottom: 0,
    left: 0,
    borderBottomWidth: 4,
    borderLeftWidth: 4,
    borderBottomLeftRadius: 16,
  },
  cornerBR: {
    bottom: 0,
    right: 0,
    borderBottomWidth: 4,
    borderRightWidth: 4,
    borderBottomRightRadius: 16,
  },
  laserLine: {
    position: 'absolute',
    width: '90%',
    height: 2,
    backgroundColor: '#EF4444',
    shadowColor: '#EF4444',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.9,
    shadowRadius: 6,
    elevation: 4,
  },
  guideInstruction: {
    marginTop: 18,
    fontSize: 13,
    color: '#F1F5F9',
    fontWeight: '600',
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 20,
    overflow: 'hidden',
  },
  bottomHintBox: {
    alignItems: 'center',
    paddingHorizontal: 20,
    gap: 10,
  },
  feedbackBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    maxWidth: '100%',
  },
  feedbackText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
    flexShrink: 1,
  },
  hintBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
  },
  hintText: {
    color: '#94A3B8',
    fontSize: 11,
  },
  fallbackInputBox: {
    paddingHorizontal: 20,
  },
  fallbackInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
  },
  fallbackInput: {
    flex: 1,
    height: 50,
    backgroundColor: '#1E293B',
    borderRadius: 12,
    paddingHorizontal: 16,
    color: '#FFFFFF',
    fontSize: 15,
    borderWidth: 1,
    borderColor: '#334155',
  },
  fallbackSubmitBtn: {
    width: 50,
    height: 50,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickCodeRow: {
    gap: 8,
  },
  quickCodeLabel: {
    fontSize: 12,
    color: '#94A3B8',
    fontWeight: '600',
  },
  quickChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  quickChip: {
    backgroundColor: '#1E293B',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#334155',
  },
  quickChipText: {
    color: '#38BDF8',
    fontSize: 12,
    fontWeight: '600',
  },
});
