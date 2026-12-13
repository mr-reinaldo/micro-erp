import React, { useEffect, useState } from 'react';
import { Tabs } from 'expo-router';
import {
  View,
  StyleSheet,
  Pressable,
  Animated,
  Easing,
} from 'react-native';
import { AppIcon } from '@/components/brand/AppIcon';
import type { IconName } from '@/components/brand/icons';
import { Radius } from '@/constants/theme';
import { useAppSafeArea } from '@/hooks/use-app-safe-area';
import { useAppTheme } from '@/hooks/use-app-theme';
import { usePdvDraftStore } from '@/stores/pdv-draft.store';

function TabIconPill({
  name,
  focused,
  color,
  pillColor,
  accentColor,
}: {
  name: IconName;
  focused: boolean;
  color: string;
  pillColor: string;
  accentColor: string;
}) {
  const [pillProgress] = useState(() => new Animated.Value(focused ? 1 : 0));
  const [iconScale] = useState(() => new Animated.Value(focused ? 1.05 : 1));

  useEffect(() => {
    Animated.parallel([
      Animated.spring(pillProgress, {
        toValue: focused ? 1 : 0,
        speed: 26,
        bounciness: 5,
        useNativeDriver: true,
      }),
      Animated.spring(iconScale, {
        toValue: focused ? 1.07 : 1,
        speed: 28,
        bounciness: 6,
        useNativeDriver: true,
      }),
    ]).start();
  }, [focused, iconScale, pillProgress]);

  const pillScaleX = pillProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [0.55, 1],
  });

  return (
    <View style={styles.iconPill}>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.iconPillBg,
          {
            backgroundColor: pillColor,
            opacity: pillProgress,
            transform: [{ scaleX: pillScaleX }],
          },
        ]}
      />
      <Animated.View style={{ transform: [{ scale: iconScale }] }}>
        <AppIcon
          name={name}
          size={21}
          color={color}
          accent={focused ? accentColor : color}
          strokeWidth={focused ? 2 : 1.75}
        />
      </Animated.View>
    </View>
  );
}

function AnimatedTabBarButton(props: any) {
  const [pressScale] = useState(() => new Animated.Value(1));

  return (
    <Pressable
      {...props}
      onPressIn={(e) => {
        Animated.spring(pressScale, {
          toValue: 0.92,
          speed: 45,
          bounciness: 4,
          useNativeDriver: true,
        }).start();
        props.onPressIn?.(e);
      }}
      onPressOut={(e) => {
        Animated.spring(pressScale, {
          toValue: 1,
          speed: 36,
          bounciness: 5,
          useNativeDriver: true,
        }).start();
        props.onPressOut?.(e);
      }}
    >
      <Animated.View style={[styles.tabButtonInner, { transform: [{ scale: pressScale }] }]}>
        {props.children}
      </Animated.View>
    </Pressable>
  );
}

export default function TabLayout() {
  const { colors } = useAppTheme();
  const { tabBottomInset } = useAppSafeArea();
  const totalItensQtd = usePdvDraftStore((s) => s.totalItensQtd);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        animation: 'fade',
        transitionSpec: {
          animation: 'timing',
          config: {
            duration: 165,
            easing: Easing.out(Easing.cubic),
          },
        },
        sceneStyle: {
          backgroundColor: colors.background,
        },
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textSecondary,
        tabBarStyle: {
          backgroundColor: colors.card,
          borderTopColor: colors.border,
          borderTopWidth: 1,
          height: 62 + tabBottomInset,
          paddingBottom: tabBottomInset,
          paddingTop: 6,
          elevation: 8,
          shadowColor: '#06252B',
          shadowOffset: { width: 0, height: -2 },
          shadowOpacity: 0.06,
          shadowRadius: 8,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '700',
          marginTop: 2,
          letterSpacing: -0.1,
        },
        tabBarItemStyle: {
          paddingVertical: 2,
        },
        tabBarButton: (props) => <AnimatedTabBarButton {...props} />,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Início',
          tabBarLabel: 'Início',
          tabBarIcon: ({ color, focused }) => (
            <TabIconPill
              name="painel"
              focused={focused}
              color={String(color)}
              pillColor={colors.tabActivePill}
              accentColor={colors.accent}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="pdv"
        options={{
          title: 'Vender',
          tabBarLabel: 'Vender',
          tabBarBadge: totalItensQtd > 0 ? totalItensQtd : undefined,
          tabBarBadgeStyle: {
            backgroundColor: colors.accent,
            color: '#FFFFFF',
            fontSize: 10,
            fontWeight: '800',
          },
          tabBarIcon: ({ color, focused }) => (
            <TabIconPill
              name="pdv"
              focused={focused}
              color={String(color)}
              pillColor={colors.tabActivePill}
              accentColor={colors.accent}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="caixa"
        options={{
          title: 'Caixa',
          tabBarLabel: 'Caixa',
          tabBarIcon: ({ color, focused }) => (
            <TabIconPill
              name="livro-caixa"
              focused={focused}
              color={String(color)}
              pillColor={colors.tabActivePill}
              accentColor={colors.accent}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="estoque"
        options={{
          title: 'Estoque',
          tabBarLabel: 'Estoque',
          tabBarIcon: ({ color, focused }) => (
            <TabIconPill
              name="estoque"
              focused={focused}
              color={String(color)}
              pillColor={colors.tabActivePill}
              accentColor={colors.accent}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="cadastros"
        options={{
          title: 'Mais',
          tabBarLabel: 'Mais',
          tabBarIcon: ({ color, focused }) => (
            <TabIconPill
              name="configuracoes"
              focused={focused}
              color={String(color)}
              pillColor={colors.tabActivePill}
              accentColor={colors.accent}
            />
          ),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  iconPill: {
    width: 54,
    height: 30,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  iconPillBg: {
    ...StyleSheet.absoluteFill,
    borderRadius: Radius.pill,
  },
  tabButtonInner: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
