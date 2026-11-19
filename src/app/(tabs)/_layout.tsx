import React from 'react';
import { Tabs } from 'expo-router';
import { useColorScheme, Platform } from 'react-native';
import {
  LayoutDashboard,
  ShoppingCart,
  CircleDollarSign,
  Package,
  Users,
} from 'lucide-react-native';
import { Colors } from '@/constants/theme';

export default function TabLayout() {
  const scheme = useColorScheme();
  const colors = Colors[scheme === 'dark' ? 'dark' : 'light'];

  return (
    <Tabs
      screenOptions={{
        headerShown: true,
        headerStyle: {
          backgroundColor: colors.card,
        },
        headerTitleStyle: {
          fontWeight: '700',
          fontSize: 18,
          color: colors.text,
        },
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textSecondary,
        tabBarStyle: {
          backgroundColor: colors.card,
          borderTopColor: colors.border,
          height: Platform.OS === 'ios' ? 88 : 64,
          paddingBottom: Platform.OS === 'ios' ? 28 : 10,
          paddingTop: 8,
        },
        tabBarLabelStyle: {
          fontSize: 12,
          fontWeight: '600',
        },
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Dashboard',
          tabBarLabel: 'Início',
          tabBarIcon: ({ color, size }) => (
            <LayoutDashboard size={size ?? 22} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="pdv"
        options={{
          title: 'Ponto de Venda',
          tabBarLabel: 'PDV',
          tabBarIcon: ({ color, size }) => (
            <ShoppingCart size={size ?? 22} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="caixa"
        options={{
          title: 'Livro-Caixa',
          tabBarLabel: 'Caixa',
          tabBarIcon: ({ color, size }) => (
            <CircleDollarSign size={size ?? 22} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="estoque"
        options={{
          title: 'Estoque',
          tabBarLabel: 'Estoque',
          tabBarIcon: ({ color, size }) => (
            <Package size={size ?? 22} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="cadastros"
        options={{
          title: 'Cadastros',
          tabBarLabel: 'Mais',
          tabBarIcon: ({ color, size }) => (
            <Users size={size ?? 22} color={color} />
          ),
        }}
      />
    </Tabs>
  );
}
