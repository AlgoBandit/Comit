import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Tabs } from 'expo-router';
import { type ComponentProps, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { usePush } from '../../push';
import { usePendingInvite } from '../../session';
import { colors } from '../../theme';

type Icon = ComponentProps<typeof Ionicons>['name'];
const TABS: { name: string; label: string; icon: Icon }[] = [
  { name: 'index', label: 'tabs.home', icon: 'home-outline' },
  { name: 'commitments', label: 'tabs.commitments', icon: 'checkmark-done-outline' },
  { name: 'people', label: 'tabs.people', icon: 'people-outline' },
  { name: 'assistant', label: 'tabs.assistant', icon: 'sparkles-outline' },
  { name: 'timeline', label: 'tabs.timeline', icon: 'time-outline' },
];

export default function TabsLayout() {
  const { t } = useTranslation();
  usePush();
  const pendingInvite = usePendingInvite((s) => s.token);
  useEffect(() => {
    // An invitation link opened before sign-in opens now.
    if (pendingInvite) router.push(`/invite?token=${pendingInvite}`);
  }, [pendingInvite]);
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: colors.background },
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
        tabBarActiveTintColor: colors.accentSoft,
        tabBarInactiveTintColor: colors.textMuted,
      }}
    >
      {TABS.map((tab) => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          options={{
            title: t(tab.label),
            tabBarIcon: ({ focused, size }) => (
              <Ionicons
                name={tab.icon}
                size={size}
                color={focused ? colors.accentSoft : colors.textMuted}
              />
            ),
          }}
        />
      ))}
    </Tabs>
  );
}
