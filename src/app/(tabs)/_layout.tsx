import React from 'react';
import { Tabs } from 'expo-router';
import { useColorScheme, TouchableOpacity } from 'react-native';
import {
  LayoutDashboard,
  ShoppingCart,
  CircleDollarSign,
  Package,
  Layers,
} from 'lucide-react-native';
import { Colors } from '@/constants/theme';
import { useAppSafeArea } from '@/hooks/use-app-safe-area';

export default function TabLayout() {
  const scheme = useColorScheme();
  const colors = Colors[scheme === 'dark' ? 'dark' : 'light'];
  const { tabBottomInset } = useAppSafeArea();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textSecondary,
        tabBarStyle: {
          backgroundColor: colors.card,
          borderTopColor: colors.border,
          borderTopWidth: 1,
          height: 56 + tabBottomInset,
          paddingBottom: tabBottomInset,
          paddingTop: 6,
          elevation: 8,
          shadowColor: '#000',
          shadowOffset: { width: 0, height: -2 },
          shadowOpacity: 0.05,
          shadowRadius: 4,
        },
        tabBarLabelStyle: {
          fontSize: 12,
          fontWeight: '700',
          marginTop: -2,
        },
        tabBarItemStyle: {
          borderRadius: 14,
          marginHorizontal: 4,
          marginVertical: 2,
        },
        tabBarButton: (props) => (
          <TouchableOpacity
            {...(props as any)}
            activeOpacity={0.65}
          />
        ),
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Dashboard',
          tabBarLabel: 'Início',
          tabBarIcon: ({ color, size }) => (
            <LayoutDashboard size={size ?? 22} color={color} strokeWidth={2.2} />
          ),
        }}
      />
      <Tabs.Screen
        name="pdv"
        options={{
          title: 'PDV',
          tabBarLabel: 'PDV',
          tabBarIcon: ({ color, size }) => (
            <ShoppingCart size={size ?? 22} color={color} strokeWidth={2.2} />
          ),
        }}
      />
      <Tabs.Screen
        name="caixa"
        options={{
          title: 'Caixa',
          tabBarLabel: 'Caixa',
          tabBarIcon: ({ color, size }) => (
            <CircleDollarSign size={size ?? 22} color={color} strokeWidth={2.2} />
          ),
        }}
      />
      <Tabs.Screen
        name="estoque"
        options={{
          title: 'Estoque',
          tabBarLabel: 'Estoque',
          tabBarIcon: ({ color, size }) => (
            <Package size={size ?? 22} color={color} strokeWidth={2.2} />
          ),
        }}
      />
      <Tabs.Screen
        name="cadastros"
        options={{
          title: 'Mais',
          tabBarLabel: 'Mais',
          tabBarIcon: ({ color, size }) => (
            <Layers size={size ?? 22} color={color} strokeWidth={2.2} />
          ),
        }}
      />
    </Tabs>
  );
}
