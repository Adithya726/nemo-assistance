import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import Animated, { FadeInDown, FadeInUp, ZoomIn } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { Nemo, GazeArea } from '../components/Nemo';
import { T } from '../components/ui';
import { useAuth } from '../lib/auth';
import { kv } from '../lib/storage';
import { colors } from '../lib/theme';

export default function Splash() {
  const { user, ready } = useAuth();
  const [minTime, setMinTime] = useState(false);
  useEffect(() => { const t = setTimeout(() => setMinTime(true), 1900); return () => clearTimeout(t); }, []);
  useEffect(() => {
    if (!ready || !minTime) return;
    (async () => {
      if (!user) { router.replace((await kv.get('nemo_intro_seen', false)) ? '/auth' : '/intro'); return; }
      router.replace(user.onboarding?.completed ? '/home' : '/onboarding');
    })();
  }, [ready, minTime, user]);
  return (
    <GazeArea>
      <LinearGradient colors={['#FFF8F2', '#E3FBF4']} style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <Animated.View entering={ZoomIn.springify().damping(9).delay(150)}>
          <Nemo mood="wave" size={200} jar={false} />
        </Animated.View>
        <Animated.View entering={FadeInUp.delay(600).springify()} style={{ alignItems: 'center', marginTop: 18 }}>
          <T size={44} weight="extrabold" style={{ letterSpacing: -1.5 }}>nemo</T>
          <T size={16} color={colors.sub} weight="semibold">your friendly money buddy</T>
        </Animated.View>
        <Animated.View entering={FadeInDown.delay(1100)} style={{ position: 'absolute', bottom: 60, flexDirection: 'row', gap: 6 }}>
          {[0, 1, 2].map(i => <View key={i} style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: i === 1 ? colors.mintDeep : colors.mint, opacity: 0.4 + i * 0.2 }} />)}
        </Animated.View>
      </LinearGradient>
    </GazeArea>
  );
}
