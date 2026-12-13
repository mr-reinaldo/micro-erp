import React, { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  Keyboard,
  Platform,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  Animated,
  Easing,
  PanResponder,
} from 'react-native';
import { AppIcon } from '@/components/brand/AppIcon';
import { Radius, Shadows } from '@/constants/theme';
import { useAppSafeArea } from '@/hooks/use-app-safe-area';
import { useAppTheme } from '@/hooks/use-app-theme';

interface AppModalProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  scrollable?: boolean;
  closeOnBackdrop?: boolean;
  enableSwipeToClose?: boolean;
}

export function AppModal({
  visible,
  onClose,
  title,
  subtitle,
  children,
  footer,
  scrollable = true,
  closeOnBackdrop = true,
  enableSwipeToClose = true,
}: AppModalProps) {
  const { colors } = useAppTheme();
  const { topInset, modalBottomInset } = useAppSafeArea();
  const { height: windowHeight } = useWindowDimensions();

  const [shouldRender, setShouldRender] = useState(visible);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [translateY] = useState(() => new Animated.Value(68));
  const [dragY] = useState(() => new Animated.Value(0));
  const [sheetOpacity] = useState(() => new Animated.Value(0));
  const [backdropOpacity] = useState(() => new Animated.Value(0));

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: (_evt, gs) =>
          enableSwipeToClose &&
          closeOnBackdrop &&
          gs.dy > 8 &&
          gs.dy > Math.abs(gs.dx),
        onPanResponderMove: (_evt, gs) => {
          if (gs.dy > 0) {
            dragY.setValue(gs.dy);
          }
        },
        onPanResponderRelease: (_evt, gs) => {
          if (gs.dy > 70 || gs.vy > 0.6) {
            onClose();
          } else {
            Animated.spring(dragY, {
              toValue: 0,
              speed: 24,
              bounciness: 4,
              useNativeDriver: true,
            }).start();
          }
        },
        onPanResponderTerminate: () => {
          Animated.spring(dragY, {
            toValue: 0,
            speed: 24,
            bounciness: 4,
            useNativeDriver: true,
          }).start();
        },
      }),
    [closeOnBackdrop, dragY, enableSwipeToClose, onClose],
  );

  useLayoutEffect(() => {
    if (visible) {
      setShouldRender(true);
    }
  }, [visible]);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, (e) => {
      setKeyboardHeight(e.endCoordinates.height);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardHeight(0);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  useEffect(() => {
    translateY.stopAnimation();
    dragY.stopAnimation();
    sheetOpacity.stopAnimation();
    backdropOpacity.stopAnimation();

    if (visible) {
      dragY.setValue(0);
      translateY.setValue(68);
      sheetOpacity.setValue(0);
      backdropOpacity.setValue(0);

      Animated.parallel([
        Animated.timing(backdropOpacity, {
          toValue: 1,
          duration: 210,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(sheetOpacity, {
          toValue: 1,
          duration: 180,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.spring(translateY, {
          toValue: 0,
          speed: 20,
          bounciness: 4,
          useNativeDriver: true,
        }),
      ]).start();
    } else if (shouldRender) {
      Keyboard.dismiss();
      setKeyboardHeight(0);

      Animated.parallel([
        Animated.timing(backdropOpacity, {
          toValue: 0,
          duration: 165,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(sheetOpacity, {
          toValue: 0,
          duration: 150,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(translateY, {
          toValue: 64,
          duration: 165,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start(({ finished }) => {
        if (finished) {
          dragY.setValue(0);
          setShouldRender(false);
        }
      });
    }
  }, [visible, shouldRender, translateY, dragY, sheetOpacity, backdropOpacity]);

  if (!shouldRender && !visible) {
    return null;
  }

  // Altura máxima dinâmica da área rolável: usa até 78% da janela quando sem teclado
  // e encolhe automaticamente acima do teclado virtual no Android e iOS.
  const headerEstimatedHeight = title ? 76 : 28;
  const footerEstimatedHeight = footer ? 76 : 0;
  const availableSheetHeight = Math.max(
    240,
    windowHeight - topInset - 16 - keyboardHeight,
  );
  const dynamicScrollMaxHeight = Math.min(
    Math.round(windowHeight * 0.78) - footerEstimatedHeight,
    Math.max(
      140,
      availableSheetHeight -
        headerEstimatedHeight -
        footerEstimatedHeight -
        (keyboardHeight > 0 ? 12 : modalBottomInset),
    ),
  );

  return (
    <Modal
      visible={shouldRender || visible}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={[styles.overlay, keyboardHeight > 0 ? { paddingBottom: keyboardHeight } : null]}>
        <TouchableWithoutFeedback onPress={closeOnBackdrop ? onClose : undefined}>
          <Animated.View style={[styles.backdrop, { opacity: backdropOpacity }]} />
        </TouchableWithoutFeedback>

        <Animated.View
          style={[
            styles.sheetContainer,
            {
              backgroundColor: colors.card,
              paddingBottom: keyboardHeight > 0 ? 10 : modalBottomInset,
              maxHeight: availableSheetHeight,
              borderTopColor: colors.border,
              opacity: sheetOpacity,
              transform: [{ translateY: Animated.add(translateY, dragY) }],
            },
            Shadows.modal,
          ]}
        >
          {/* Drag handle sutil (exclusivo para gesto de arrastar para baixo) */}
          <View style={styles.handleContainer} {...panResponder.panHandlers}>
            <View style={[styles.handle, { backgroundColor: colors.borderStrong }]} />
          </View>

          {/* Cabeçalho */}
          {title ? (
            <View style={[styles.header, { borderBottomColor: colors.border }]}>
              <View style={styles.titleArea}>
                <Text
                  style={[styles.title, { color: colors.text }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.85}
                  maxFontSizeMultiplier={1.15}
                >
                  {title}
                </Text>
                {subtitle ? (
                  <Text
                    style={[styles.subtitle, { color: colors.textSecondary }]}
                    numberOfLines={2}
                    maxFontSizeMultiplier={1.15}
                  >
                    {subtitle}
                  </Text>
                ) : null}
              </View>

              <TouchableOpacity
                onPress={onClose}
                activeOpacity={0.65}
                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                style={[styles.closeButton, { backgroundColor: colors.backgroundElement }]}
                accessibilityRole="button"
                accessibilityLabel="Fechar janela"
              >
                <AppIcon
                  name="fechar"
                  size={18}
                  color={colors.textSecondary}
                  accent={colors.textSecondary}
                  strokeWidth={2.2}
                />
              </TouchableOpacity>
            </View>
          ) : null}

          {/* Conteúdo */}
          {scrollable ? (
            <ScrollView
              style={{ maxHeight: dynamicScrollMaxHeight, flexShrink: 1 }}
              contentContainerStyle={styles.scrollContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={true}
              persistentScrollbar={true}
            >
              {children}
            </ScrollView>
          ) : (
            <View style={styles.contentArea}>{children}</View>
          )}

          {/* Rodapé fixo opcional */}
          {footer ? (
            <View style={[styles.footerContainer, { borderTopColor: colors.border }]}>
              {footer}
            </View>
          ) : null}
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(4, 20, 23, 0.58)',
  },
  sheetContainer: {
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    borderTopWidth: 1,
    width: '100%',
    overflow: 'hidden',
  },
  handleContainer: {
    alignItems: 'center',
    paddingVertical: 10,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  titleArea: {
    flex: 1,
    paddingRight: 12,
  },
  title: {
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 12,
    marginTop: 2,
    fontWeight: '500',
    lineHeight: 16,
  },
  closeButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 24,
  },
  contentArea: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 20,
  },
  footerContainer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 20,
    paddingTop: 12,
  },
});
