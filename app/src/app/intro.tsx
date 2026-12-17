import React, { useRef, useState } from 'react';
import { NativeScrollEvent, NativeSyntheticEvent, ScrollView, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import Animated, { FadeIn, useAnimatedStyle, withSpring } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GazeArea, Nemo, NemoMood } from '../components/Nemo';
import { Button, Press, T } from '../components/ui';
import { colors } from '../lib/theme';
import { kv } from '../lib/storage';

const SLIDES: { mood: NemoMood; jar?: boolean; title: string; body: string; bg: string }[] = [
  { mood: 'wave', title: "Hi, I'm Nemo!", body: 'I help you understand your money — no spreadsheets, no jargon, just friendly nudges.', bg: '#E3FBF4' },
  { mood: 'happy', jar: true, title: 'See where every rupee goes', body: 'Add expenses in seconds or drop in a bank statement. I sort Swiggy, Uber, rent and more for you.', bg: '#FFF3D1' },
  { mood: 'celebrate', title: 'Save for what matters', body: 'Set goals, get gentle alerts before you overspend, and ask me anything — like "Can I afford this?"', bg: '#FFE6E2' },
];

function Dot({ active }: { active: boolean }) {
  const st = useAnimatedStyle(() => ({ width: withSpring(active ? 26 : 8), backgroundColor: active ? colors.mintDeep : '#E6D9CC' }));
  return <Animated.View style={[{ height: 8, borderRadius: 4 }, st]} />;
}

export default function Intro() {
  const { width } = useWindowDimensions();
  const [i, setI] = useState(0);
  const ref = useRef<any>(null);
  const finish = async (mode: 'signup' | 'login') => { await kv.set('nemo_intro_seen', true); router.replace(`/auth?mode=${mode}`); };
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => setI(Math.round(e.nativeEvent.contentOffset.x / width));
  const next = () => { if (i < SLIDES.length - 1) { ref.current?.scrollTo({ x: (i + 1) * width, animated: true }); setI(i + 1); } else finish('signup'); };
  return (
    <GazeArea>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: 20, height: 44, alignItems: 'center' }}>
          {i < SLIDES.length - 1 && <Press onPress={() => finish('signup')}><T weight="bold" color={colors.sub}>Skip</T></Press>}
        </View>
        <ScrollView ref={ref} horizontal pagingEnabled showsHorizontalScrollIndicator={false} onMomentumScrollEnd={onScroll} scrollEventThrottle={16} style={{ flex: 1 }}>
          {SLIDES.map((s, idx) => (
            <View key={idx} style={{ width, alignItems: 'center', paddingHorizontal: 28, justifyContent: 'center' }}>
              <View style={{ width: 280, height: 280, borderRadius: 140, backgroundColor: s.bg, alignItems: 'center', justifyContent: 'center' }}>
                {i === idx && <Animated.View entering={FadeIn.duration(300)}><Nemo mood={s.mood} jar={s.jar} size={210} /></Animated.View>}
              </View>
              <T size={30} weight="extrabold" center style={{ marginTop: 36 }}>{s.title}</T>
              <T size={16} color={colors.sub} center style={{ marginTop: 12, lineHeight: 24, maxWidth: 340 }}>{s.body}</T>
            </View>
          ))}
        </ScrollView>
        <View style={{ padding: 24, gap: 18 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 8 }}>{SLIDES.map((_, idx) => <Dot key={idx} active={idx === i} />)}</View>
          <Button title={i === SLIDES.length - 1 ? "Let's get started" : 'Next'} onPress={next} />
          <Press onPress={() => finish('login')} style={{ alignSelf: 'center', padding: 6 }}><T weight="semibold" color={colors.sub}>I already have an account · <T weight="bold" color={colors.mintDeep}>Log in</T></T></Press>
        </View>
      </SafeAreaView>
    </GazeArea>
  );
}
