import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router/js-tabs';
import type { ComponentProps } from 'react';
import { StyleSheet, type ColorValue } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useQueueStore } from '@/features/attendance/offline/store';
import { colors, icon, spacing, tabBar } from '@/shared/ui/theme';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

/** Icono de pestaña: outline inactivo, relleno solo en la pestaña activa. */
function tabIcon(active: IoniconName, inactive: IoniconName) {
  function TabIcon({ focused, color }: { focused: boolean; color: ColorValue }) {
    return <Ionicons name={focused ? active : inactive} color={String(color)} size={icon.lg} />;
  }
  return TabIcon;
}

export default function TabsLayout() {
  const queued = useQueueStore((s) => s.queued);
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textSubtle,
        tabBarLabelStyle: tabBar.label,
        tabBarBadgeStyle: { ...tabBar.badge, backgroundColor: colors.warning, color: colors.onPrimary },
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          borderTopWidth: StyleSheet.hairlineWidth,
          height: tabBar.height + insets.bottom,
          paddingTop: spacing.xs + 2,
          paddingBottom: Math.max(insets.bottom, spacing.sm),
          elevation: 0,
          shadowOpacity: 0,
        },
        tabBarItemStyle: { minHeight: 48 },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Inicio',
          tabBarAccessibilityLabel: 'Inicio',
          tabBarIcon: tabIcon('home', 'home-outline'),
        }}
      />
      <Tabs.Screen
        name="history"
        options={{
          title: 'Historial',
          tabBarAccessibilityLabel:
            queued > 0 ? `Historial, ${queued} ${queued === 1 ? 'marcación' : 'marcaciones'} por enviar` : 'Historial',
          tabBarBadge: queued > 0 ? queued : undefined,
          tabBarIcon: tabIcon('time', 'time-outline'),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Perfil',
          tabBarAccessibilityLabel: 'Perfil',
          tabBarIcon: tabIcon('person', 'person-outline'),
        }}
      />
    </Tabs>
  );
}
