import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  type GestureResponderEvent,
  type Insets,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

interface FadeSlideInProps {
  children: React.ReactNode;
  delay?: number;
  duration?: number;
  distance?: number;
  direction?: 'up' | 'down' | 'left' | 'right';
  /** Reexecuta uma microtransição suave quando esta chave muda (ex.: troca de aba interna ou filtro) */
  triggerKey?: string | number;
  style?: StyleProp<ViewStyle>;
}

/**
 * Entrada suave acelerada na thread nativa (opacity + transform).
 */
export function FadeSlideIn({
  children,
  delay = 0,
  duration = 240,
  distance = 12,
  direction = 'up',
  triggerKey,
  style,
}: FadeSlideInProps) {
  const initialOffset =
    direction === 'up' || direction === 'left' ? distance : -distance;

  const [opacity] = useState(() => new Animated.Value(0));
  const [offset] = useState(() => new Animated.Value(initialOffset));
  const hasMountedRef = useRef(false);

  useEffect(() => {
    const isRetrigger = hasMountedRef.current;
    hasMountedRef.current = true;

    opacity.stopAnimation();
    offset.stopAnimation();

    opacity.setValue(isRetrigger ? 0.35 : 0);
    offset.setValue(isRetrigger ? initialOffset * 0.65 : initialOffset);

    const anim = Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: isRetrigger ? Math.max(150, Math.round(duration * 0.75)) : duration,
        delay: isRetrigger ? 0 : delay,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(offset, {
        toValue: 0,
        duration: isRetrigger ? Math.max(160, Math.round(duration * 0.8)) : duration,
        delay: isRetrigger ? 0 : delay,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]);

    anim.start();
    return () => anim.stop();
  }, [delay, duration, initialOffset, offset, opacity, triggerKey]);

  const transform =
    direction === 'left' || direction === 'right'
      ? [{ translateX: offset }]
      : [{ translateY: offset }];

  return (
    <Animated.View style={[style, { opacity, transform }]}>
      {children}
    </Animated.View>
  );
}

interface ScalePressableProps {
  children: React.ReactNode;
  onPress?: (event: GestureResponderEvent) => void;
  disabled?: boolean;
  activeScale?: number;
  style?: StyleProp<ViewStyle>;
  containerStyle?: StyleProp<ViewStyle>;
  hitSlop?: Insets | number;
  accessibilityRole?: 'button' | 'link' | 'tab' | 'menuitem';
  accessibilityLabel?: string;
}

/**
 * Superfície clicável com resposta elástica imediata em 60/120fps (useNativeDriver).
 */
export function ScalePressable({
  children,
  onPress,
  disabled = false,
  activeScale = 0.96,
  style,
  containerStyle,
  hitSlop,
  accessibilityRole = 'button',
  accessibilityLabel,
}: ScalePressableProps) {
  const [scale] = useState(() => new Animated.Value(1));

  const handlePressIn = () => {
    if (disabled) return;
    Animated.spring(scale, {
      toValue: activeScale,
      speed: 44,
      bounciness: 4,
      useNativeDriver: true,
    }).start();
  };

  const handlePressOut = () => {
    if (disabled) return;
    Animated.spring(scale, {
      toValue: 1,
      speed: 38,
      bounciness: 5,
      useNativeDriver: true,
    }).start();
  };

  return (
    <Animated.View style={[containerStyle, { transform: [{ scale }] }]}>
      <Pressable
        onPress={onPress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        disabled={disabled}
        hitSlop={hitSlop}
        accessibilityRole={accessibilityRole}
        accessibilityLabel={accessibilityLabel}
        style={style}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
}

interface AnimatedFloatingBarProps {
  children: React.ReactNode;
  /** Dispara um pulso elástico discreto sempre que o contador/valor mudar */
  pulseKey?: string | number;
  style?: StyleProp<ViewStyle>;
}

/**
 * Cápsula flutuante com entrada spring de baixo para cima e micro-pulso ao atualizar itens.
 */
export function AnimatedFloatingBar({
  children,
  pulseKey,
  style,
}: AnimatedFloatingBarProps) {
  const [translateY] = useState(() => new Animated.Value(36));
  const [opacity] = useState(() => new Animated.Value(0));
  const [scale] = useState(() => new Animated.Value(0.94));
  const mountedRef = useRef(false);

  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 180,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.spring(translateY, {
        toValue: 0,
        speed: 22,
        bounciness: 6,
        useNativeDriver: true,
      }),
      Animated.spring(scale, {
        toValue: 1,
        speed: 22,
        bounciness: 6,
        useNativeDriver: true,
      }),
    ]).start(() => {
      mountedRef.current = true;
    });
  }, [opacity, scale, translateY]);

  useEffect(() => {
    if (!mountedRef.current || pulseKey === undefined) return;
    scale.stopAnimation();
    Animated.sequence([
      Animated.timing(scale, {
        toValue: 1.03,
        duration: 85,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.spring(scale, {
        toValue: 1,
        speed: 30,
        bounciness: 6,
        useNativeDriver: true,
      }),
    ]).start();
  }, [pulseKey, scale]);

  return (
    <Animated.View
      style={[
        style,
        {
          opacity,
          transform: [{ translateY }, { scale }],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

interface AnimatedVerticalBarProps {
  targetHeight: number;
  backgroundColor: string;
  delay?: number;
  style?: StyleProp<ViewStyle>;
}

/**
 * Barra vertical animada para gráficos compactos (ex.: fluxo de 7 dias no Painel).
 */
export function AnimatedVerticalBar({
  targetHeight,
  backgroundColor,
  delay = 0,
  style,
}: AnimatedVerticalBarProps) {
  const [heightAnim] = useState(() => new Animated.Value(6));

  useEffect(() => {
    const anim = Animated.timing(heightAnim, {
      toValue: Math.max(6, targetHeight),
      duration: 420,
      delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    });
    anim.start();
    return () => anim.stop();
  }, [delay, heightAnim, targetHeight]);

  return (
    <Animated.View
      style={[
        style,
        {
          height: heightAnim,
          backgroundColor,
        },
      ]}
    />
  );
}

interface PulseViewProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

/**
 * Respiração suave contínua para estados de carregamento e indicadores vivos.
 */
export function PulseView({ children, style }: PulseViewProps) {
  const [pulse] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 850,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 850,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  const scale = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.96, 1.04],
  });

  const opacity = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.78, 1],
  });

  return (
    <Animated.View style={[style, { opacity, transform: [{ scale }] }]}>
      {children}
    </Animated.View>
  );
}
