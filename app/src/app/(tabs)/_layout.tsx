import React, { useEffect } from 'react';
import { api } from '../../lib/api';
import { syncSchedules, NotifPrefs } from '../../lib/notifications';
import { View } from 'react-native';
import { Redirect, Tabs } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/build/layouts/Tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { useAnimatedStyle, withSpring } from 'react-native-reanimated';
import { Nemo } from '../../components/Nemo';
import { Press, T } from '../../components/ui';
import { colors, shadow } from '../../lib/theme';
import { useAuth } from '../../lib/auth';
import { haptic } from '../../lib/haptics';

const ICONS: Record<string, { icon: string; label: string }> = {
  home: { icon: '🏠', label: 'Home' }, money: { icon: '💸', label: 'Money' }, chat: { icon: '', label: 'Nemo' },
  goals: { icon: '🎯', label: 'Goals' }, settings: { icon: '⚙️', label: 'Settings' },
};

function TabItem({ focused, name, onPress }: { focused: boolean; name: string; onPress: () => void }) {
  const st = useAnimatedStyle(() => ({ transform: [{ translateY: withSpring(focused ? -2 : 0) }, { scale: withSpring(focused ? 1.12 : 1) }], opacity: withSpring(focused ? 1 : 0.55) }));
  return (
    <View style={{ flex: 1 }}>
    <Press onPress={onPress} haptics="select" style={{ alignItems: 'center', justifyContent: 'center', height: 62 }} accessibilityLabel={ICONS[name].label}>
      <Animated.View style={[{ alignItems: 'center' }, st]}>
        <T size={21}>{ICONS[name].icon}</T>
        <T size={11} weight={focused ? 'extrabold' : 'semibold'} color={focused ? colors.text : colors.sub} style={{ marginTop: 2 }}>{ICONS[name].label}</T>
      </Animated.View>
      {focused && <View style={{ position: 'absolute', bottom: 5, width: 5, height: 5, borderRadius: 3, backgroundColor: colors.mintDeep }} />}
    </Press>
    </View>
  );
}

function TabBar({ state, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingBottom: Math.max(insets.bottom, 10), paddingHorizontal: 14 }}>
      <View style={[{ flexDirection: 'row', backgroundColor: '#fff', borderRadius: 30, alignItems: 'center', borderWidth: 1, borderColor: colors.line }, shadow(3)]}>
        {state.routes.map((route, index) => {
          const focused = state.index === index;
          const onPress = () => {
            if (!focused) navigateToTab(route.key);
          };
          if (route.name === 'chat') {
            return (
              <View key={route.key} style={{ flex: 1, alignItems: 'center' }}>
                <Press onPress={() => { haptic.medium(); onPress(); }} haptics="none" scaleTo={0.9} accessibilityLabel="Chat with Nemo"
                  style={[{ marginTop: -34, width: 72, height: 72, borderRadius: 36, backgroundColor: focused ? colors.mintSoft : '#fff', alignItems: 'center', justifyContent: 'center', borderWidth: 4, borderColor: colors.bg }, shadow(3)]}>
                  <Nemo size={62} mood={focused ? 'happy' : 'wave'} interactive={false} sparkles={false} />
                </Press>
                <T size={11} weight="extrabold" color={focused ? colors.text : colors.sub} style={{ marginTop: 2, marginBottom: 6 }}>Nemo</T>
              </View>
            );
          }
          return <TabItem key={route.key} name={route.name} focused={focused} onPress={onPress} />;
        })}
      </View>
    </View>
  );
}

export default function TabsLayout() {
  const { user, ready } = useAuth();
  useEffect(() => {
    if (!user) return;
    api<{ prefs: NotifPrefs }>('/notifications/prefs').then(r => syncSchedules(r.prefs)).catch(() => {});
  }, [user?.id]);
  if (ready && !user) return <Redirect href="/auth" />;
  return (
    <Tabs tabBar={p => <TabBar {...p} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.bg } } as any}>
      <Tabs.Screen name="home" />
      <Tabs.Screen name="money" />
      <Tabs.Screen name="chat" />
      <Tabs.Screen name="goals" />
      <Tabs.Screen name="settings" />
    </Tabs>
  );
}
