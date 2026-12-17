import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View, ViewStyle } from 'react-native';
import Animated, {
  Easing, SharedValue, cancelAnimation, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { haptic } from '../lib/haptics';

export type NemoMood = 'happy' | 'wave' | 'thinking' | 'celebrate' | 'worried' | 'sleepy' | 'listening';

/* ------------------------------------------------------------------ */
/* Gaze: screens wrap content in <GazeArea> so Nemo's eyes follow touch */
/* ------------------------------------------------------------------ */
type GazeListener = (x: number, y: number, active: boolean) => void;
const GazeContext = createContext<{ subscribe: (l: GazeListener) => () => void } | null>(null);

export function GazeArea({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  const listeners = useRef(new Set<GazeListener>()).current;
  const value = useMemo(() => ({ subscribe: (l: GazeListener) => { listeners.add(l); return () => { listeners.delete(l); }; } }), []);
  const emit = (e: any, active: boolean) => {
    const t = e.nativeEvent?.touches?.[0] || e.nativeEvent;
    if (t?.pageX !== undefined) listeners.forEach(l => l(t.pageX, t.pageY, active));
  };
  return (
    <GazeContext.Provider value={value}>
      <View style={[{ flex: 1 }, style]} onTouchStart={e => emit(e, true)} onTouchMove={e => emit(e, true)} onTouchEnd={e => emit(e, false)}
        // web: follow the mouse too
        {...({ onMouseMove: (e: any) => emit(e, true) } as any)}>
        {children}
      </View>
    </GazeContext.Provider>
  );
}

/* --------------------------- small pieces --------------------------- */
const STAR = 'M10 0 C11 6 14 9 20 10 C14 11 11 14 10 20 C9 14 6 11 0 10 C6 9 9 6 10 0 Z';

function Sparkle({ x, y, s, delay, u, intense }: { x: number; y: number; s: number; delay: number; u: number; intense: boolean }) {
  const v = useSharedValue(0.4);
  useEffect(() => {
    v.value = withDelay(delay, withRepeat(withSequence(withTiming(1, { duration: intense ? 420 : 900 }), withTiming(0.35, { duration: intense ? 420 : 1100 })), -1, false));
    return () => cancelAnimation(v);
  }, [intense]);
  const st = useAnimatedStyle(() => ({ opacity: 0.35 + v.value * 0.65, transform: [{ scale: v.value }, { rotate: `${v.value * 45}deg` }] }));
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: x * u, top: y * u, width: s * u, height: s * u }, st]}>
      <Svg width={s * u} height={s * u} viewBox="0 0 20 20"><Path d={STAR} fill="#FFC845" /></Svg>
    </Animated.View>
  );
}

const CONFETTI_COLORS = ['#FFC845', '#FF7A6B', '#FF9EB5', '#7CB8FF', '#4FE0C1', '#B79CFF'];
function ConfettiPiece({ p, i, u }: { p: SharedValue<number>; i: number; u: number }) {
  const cfg = useMemo(() => {
    const angle = (-Math.PI / 2) + (i / 16 - 0.5) * Math.PI * 1.5 + (Math.random() - 0.5) * 0.4;
    return { angle, dist: 70 + Math.random() * 50, spin: (Math.random() - 0.5) * 720, color: CONFETTI_COLORS[i % CONFETTI_COLORS.length], round: i % 3 === 0, w: 6 + Math.random() * 5 };
  }, [i]);
  const st = useAnimatedStyle(() => {
    const t = p.value;
    return {
      opacity: t === 0 ? 0 : 1 - Math.max(0, t - 0.6) / 0.4,
      transform: [
        { translateX: Math.cos(cfg.angle) * cfg.dist * u * t },
        { translateY: Math.sin(cfg.angle) * cfg.dist * u * t + t * t * 60 * u },
        { rotate: `${cfg.spin * t}deg` },
      ],
    };
  });
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 100 * u, top: 90 * u, width: cfg.w * u, height: (cfg.round ? cfg.w : cfg.w * 1.8) * u, borderRadius: cfg.round ? 99 : 2 * u, backgroundColor: cfg.color }, st]} />;
}

function ThinkingDots({ u }: { u: number }) {
  const dots = [0, 1, 2].map(() => useSharedValue(0)); // fixed count, hooks order stable
  useEffect(() => {
    dots.forEach((d, i) => { d.value = withDelay(i * 160, withRepeat(withSequence(withTiming(1, { duration: 300 }), withTiming(0, { duration: 300 }), withTiming(0, { duration: 300 })), -1)); });
    return () => dots.forEach(d => cancelAnimation(d));
  }, []);
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 128 * u, top: -6 * u, flexDirection: 'row', alignItems: 'flex-end', backgroundColor: '#fff', borderRadius: 99, paddingHorizontal: 9 * u, paddingVertical: 7 * u, gap: 4 * u, borderWidth: 1, borderColor: '#F0E6DC' }}>
      {dots.map((d, i) => {
        const st = useAnimatedStyle(() => ({ transform: [{ translateY: -d.value * 6 * u }], opacity: 0.45 + d.value * 0.55 }));
        return <Animated.View key={i} style={[{ width: 8 * u, height: 8 * u, borderRadius: 99, backgroundColor: '#22B79A' }, st]} />;
      })}
    </View>
  );
}

function Ring({ u, delay }: { u: number; delay: number }) {
  const v = useSharedValue(0);
  useEffect(() => { v.value = withDelay(delay, withRepeat(withTiming(1, { duration: 1600, easing: Easing.out(Easing.quad) }), -1)); return () => cancelAnimation(v); }, []);
  const st = useAnimatedStyle(() => ({ opacity: 0.5 * (1 - v.value), transform: [{ scale: 0.7 + v.value * 0.7 }] }));
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 20 * u, top: 30 * u, width: 160 * u, height: 160 * u, borderRadius: 999, borderWidth: 3 * u, borderColor: '#4FE0C1' }, st]} />;
}

function Zzz({ u }: { u: number }) {
  const v = useSharedValue(0);
  useEffect(() => { v.value = withRepeat(withTiming(1, { duration: 2200 }), -1); return () => cancelAnimation(v); }, []);
  const st = useAnimatedStyle(() => ({ opacity: Math.sin(v.value * Math.PI), transform: [{ translateY: -v.value * 26 * u }, { translateX: v.value * 12 * u }] }));
  return <Animated.Text style={[{ position: 'absolute', left: 150 * u, top: 30 * u, fontSize: 22 * u, fontWeight: '800', color: '#6B7390' }, st]}>z</Animated.Text>;
}

/* ------------------------------ mouths ------------------------------ */
function Mouth({ mood }: { mood: NemoMood }) {
  const stroke = { stroke: '#1B2340', strokeWidth: 4, strokeLinecap: 'round' as const, fill: 'none' };
  switch (mood) {
    case 'celebrate':
      return (<G><Path d="M84 126 Q100 150 116 126 Z" fill="#1B2340" /><Path d="M92 136 Q100 132 108 136 Q104 143 100 143 Q96 143 92 136 Z" fill="#FF7A8F" /></G>);
    case 'worried':
      return <Path d="M88 136 Q94 129 100 135 Q106 141 112 134" {...stroke} />;
    case 'thinking':
      return <Ellipse cx={106} cy={133} rx={5} ry={4} fill="#1B2340" />;
    case 'sleepy':
      return <Ellipse cx={100} cy={134} rx={4} ry={5} fill="#1B2340" />;
    case 'listening':
      return <Ellipse cx={100} cy={132} rx={7} ry={6} fill="#1B2340" />;
    default:
      return <Path d="M88 127 Q100 140 112 127" {...stroke} />;
  }
}

/* ------------------------------ main ------------------------------- */
type Props = { mood?: NemoMood; size?: number; jar?: boolean; interactive?: boolean; onPress?: () => void; style?: ViewStyle; sparkles?: boolean };

export function Nemo({ mood: moodProp = 'happy', size = 140, jar = false, interactive = true, onPress, style, sparkles = true }: Props) {
  const u = size / 200;
  const [reaction, setReaction] = useState<NemoMood | null>(null);
  const mood = reaction || moodProp;

  const breath = useSharedValue(0);
  const hop = useSharedValue(0);
  const squash = useSharedValue(1);
  const blink = useSharedValue(1);
  const eyeX = useSharedValue(0);
  const eyeY = useSharedValue(0);
  const arm = useSharedValue(0);
  const sweat = useSharedValue(0);
  const confetti = useSharedValue(0);
  const lastTouch = useRef(0);
  const center = useRef({ x: -1, y: -1 });
  const viewRef = useRef<any>(null);
  const gaze = useContext(GazeContext);

  // breathing
  useEffect(() => {
    const d = mood === 'sleepy' ? 2200 : mood === 'listening' ? 600 : mood === 'celebrate' ? 450 : 1500;
    breath.value = withRepeat(withSequence(withTiming(1, { duration: d, easing: Easing.inOut(Easing.sin) }), withTiming(0, { duration: d, easing: Easing.inOut(Easing.sin) })), -1);
    if (mood === 'celebrate') hop.value = withRepeat(withSequence(withTiming(-14, { duration: 260, easing: Easing.out(Easing.quad) }), withTiming(0, { duration: 260, easing: Easing.in(Easing.quad) })), 4);
    return () => cancelAnimation(breath);
  }, [mood]);

  // blinking
  useEffect(() => {
    if (mood === 'sleepy' || mood === 'celebrate') return;
    let t: ReturnType<typeof setTimeout>;
    const loop = () => {
      t = setTimeout(() => {
        blink.value = withSequence(withTiming(0.08, { duration: 70 }), withTiming(1, { duration: 120 }));
        if (Math.random() < 0.25) blink.value = withSequence(withTiming(0.08, { duration: 70 }), withTiming(1, { duration: 100 }), withTiming(0.08, { duration: 70 }), withTiming(1, { duration: 110 }));
        loop();
      }, 1800 + Math.random() * 3200);
    };
    loop();
    return () => clearTimeout(t);
  }, [mood]);

  // arm wave / idle sway
  useEffect(() => {
    if (mood === 'wave') arm.value = withRepeat(withSequence(withTiming(1, { duration: 260 }), withTiming(0.55, { duration: 260 })), -1, true);
    else if (mood === 'celebrate') arm.value = withRepeat(withSequence(withTiming(1, { duration: 200 }), withTiming(0.7, { duration: 200 })), -1, true);
    else arm.value = withRepeat(withSequence(withTiming(0.06, { duration: 1400 }), withTiming(0, { duration: 1400 })), -1, true);
    return () => cancelAnimation(arm);
  }, [mood]);

  // sweat + confetti
  useEffect(() => {
    if (mood === 'worried') sweat.value = withRepeat(withSequence(withTiming(0, { duration: 0 }), withTiming(1, { duration: 1300 })), -1);
    else { cancelAnimation(sweat); sweat.value = 0; }
    if (mood === 'celebrate') confetti.value = withRepeat(withSequence(withTiming(0, { duration: 0 }), withTiming(1, { duration: 1300, easing: Easing.out(Easing.quad) }), withTiming(1, { duration: 900 })), -1);
    else { cancelAnimation(confetti); confetti.value = 0; }
  }, [mood]);

  // thinking: eyes look up-right; otherwise idle look-around
  useEffect(() => {
    if (mood === 'thinking') { eyeX.value = withSpring(4); eyeY.value = withSpring(-5); return; }
    eyeX.value = withSpring(0); eyeY.value = withSpring(0);
    const id = setInterval(() => {
      if (Date.now() - lastTouch.current < 2500) return;
      const r = Math.random();
      if (r < 0.45) { eyeX.value = withSpring(0); eyeY.value = withSpring(0); }
      else { eyeX.value = withSpring((Math.random() - 0.5) * 9); eyeY.value = withSpring((Math.random() - 0.5) * 5); }
    }, 2600);
    return () => clearInterval(id);
  }, [mood]);

  // follow touch
  const measure = useCallback(() => {
    viewRef.current?.measureInWindow?.((x: number, y: number, w: number, h: number) => { center.current = { x: x + w / 2, y: y + h * 0.5 }; });
  }, []);
  useEffect(() => {
    if (!gaze) return;
    return gaze.subscribe((px, py, active) => {
      if (mood === 'thinking' || mood === 'sleepy') return;
      if (!active) { lastTouch.current = Date.now(); eyeX.value = withDelay(900, withSpring(0)); eyeY.value = withDelay(900, withSpring(0)); return; }
      if (center.current.x < 0) measure();
      const dx = px - center.current.x, dy = py - center.current.y;
      const len = Math.max(1, Math.hypot(dx, dy));
      const k = Math.min(1, len / 120);
      lastTouch.current = Date.now();
      eyeX.value = withSpring((dx / len) * 7 * k, { damping: 14 });
      eyeY.value = withSpring((dy / len) * 6 * k, { damping: 14 });
    });
  }, [gaze, mood]);

  const bodyStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: hop.value * u },
      { scaleX: (1 - breath.value * 0.025) * (2 - squash.value) },
      { scaleY: (1 + breath.value * 0.035) * squash.value },
    ],
  }));
  const eyesStyle = useAnimatedStyle(() => ({ transform: [{ translateX: eyeX.value * u }, { translateY: eyeY.value * u }] }));
  const blinkStyle = useAnimatedStyle(() => ({ transform: [{ scaleY: blink.value }] }));
  const rightArmStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${-arm.value * 150}deg` }] }));
  const leftArmStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${(mood === 'celebrate' ? arm.value * 150 : arm.value * 30)}deg` }] }));
  const sweatStyle = useAnimatedStyle(() => ({ opacity: sweat.value < 0.1 ? sweat.value * 10 : 1 - Math.max(0, sweat.value - 0.7) / 0.3, transform: [{ translateY: sweat.value * 16 * u }] }));
  const shadowStyle = useAnimatedStyle(() => ({ transform: [{ scaleX: 1 + hop.value / 40 }], opacity: 0.12 + hop.value / 200 }));

  const handlePress = () => {
    haptic.medium();
    squash.value = withSequence(withTiming(0.86, { duration: 90 }), withSpring(1, { damping: 5, stiffness: 260 }));
    hop.value = withSequence(withTiming(-18, { duration: 160, easing: Easing.out(Easing.quad) }), withSpring(0, { damping: 6 }));
    const reactions: NemoMood[] = ['celebrate', 'wave', 'happy'];
    setReaction(reactions[Math.floor(Math.random() * reactions.length)]);
    setTimeout(() => setReaction(null), 1400);
    onPress?.();
  };

  const closedEyes = mood === 'sleepy';
  const happyEyes = mood === 'celebrate';
  const eyeSvg = (flip: boolean) => (
    <Svg width={30 * u} height={36 * u} viewBox="0 0 30 36">
      {closedEyes ? <Path d="M4 20 Q15 28 26 20" stroke="#1B2340" strokeWidth={4} strokeLinecap="round" fill="none" />
        : happyEyes ? <Path d="M4 22 Q15 8 26 22" stroke="#1B2340" strokeWidth={4.5} strokeLinecap="round" fill="none" />
          : (<G>
            <Ellipse cx={15} cy={18} rx={13} ry={16} fill="#1B2340" />
            <Ellipse cx={15} cy={22} rx={10} ry={10} fill="#2C3866" opacity={0.6} />
            <Circle cx={flip ? 11 : 19} cy={11} r={5.2} fill="#fff" />
            <Circle cx={flip ? 20 : 10} cy={25} r={2.3} fill="#fff" opacity={0.9} />
          </G>)}
    </Svg>
  );

  const Wrapper: any = interactive ? Pressable : View;
  return (
    <Wrapper ref={viewRef} onLayout={measure} onPress={interactive ? handlePress : undefined}
      style={[{ width: size, height: size }, style]} accessibilityRole={interactive ? 'button' : undefined} accessibilityLabel="Nemo, your money buddy">
      {mood === 'listening' && (<><Ring u={u} delay={0} /><Ring u={u} delay={800} /></>)}
      <Animated.View style={[{ position: 'absolute', left: 50 * u, top: 184 * u, width: 100 * u, height: 12 * u, borderRadius: 99, backgroundColor: '#1B2340' }, shadowStyle]} />
      <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: 'bottom' } as any, bodyStyle]}>
        {/* arms (behind body) */}
        <Animated.View style={[{ position: 'absolute', left: 14 * u, top: 108 * u, width: 30 * u, height: 40 * u, transformOrigin: 'top right' } as any, leftArmStyle]}>
          <Svg width={30 * u} height={40 * u} viewBox="0 0 30 40"><Ellipse cx={14} cy={22} rx={11} ry={15} fill="#33CFAE" /><Ellipse cx={11} cy={18} rx={4} ry={6} fill="#fff" opacity={0.35} /></Svg>
        </Animated.View>
        <Animated.View style={[{ position: 'absolute', left: 156 * u, top: 108 * u, width: 30 * u, height: 40 * u, transformOrigin: 'top left' } as any, rightArmStyle]}>
          <Svg width={30 * u} height={40 * u} viewBox="0 0 30 40"><Ellipse cx={16} cy={22} rx={11} ry={15} fill="#33CFAE" /><Ellipse cx={19} cy={18} rx={4} ry={6} fill="#fff" opacity={0.35} /></Svg>
        </Animated.View>
        <Svg width={size} height={size} viewBox="0 0 200 200" style={StyleSheet.absoluteFill}>
          <Defs>
            <RadialGradient id="nemoBody" cx="38%" cy="28%" r="80%">
              <Stop offset="0" stopColor="#C4FFF0" />
              <Stop offset="0.4" stopColor="#62E8CB" />
              <Stop offset="1" stopColor="#1FB893" />
            </RadialGradient>
            <LinearGradient id="nemoFoot" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#2CC4A3" /><Stop offset="1" stopColor="#169A7C" /></LinearGradient>
          </Defs>
          <Ellipse cx={74} cy={176} rx={17} ry={10} fill="url(#nemoFoot)" />
          <Ellipse cx={126} cy={176} rx={17} ry={10} fill="url(#nemoFoot)" />
          <Path d="M100 38 C152 38 174 78 174 116 C174 154 142 176 100 176 C58 176 26 154 26 116 C26 78 48 38 100 38 Z" fill="url(#nemoBody)" />
          <Path d="M40 140 C52 164 80 172 100 172 C120 172 148 164 160 140 C150 160 126 170 100 170 C74 170 50 160 40 140 Z" fill="#14967A" opacity={0.25} />
          <Ellipse cx={68} cy={68} rx={24} ry={12} fill="#fff" opacity={0.65} transform="rotate(-28 68 68)" />
          <Circle cx={98} cy={52} r={4.5} fill="#fff" opacity={0.8} />
          <Ellipse cx={58} cy={128} rx={12} ry={7} fill="#FF8FAB" opacity={0.6} />
          <Ellipse cx={142} cy={128} rx={12} ry={7} fill="#FF8FAB" opacity={0.6} />
          <Mouth mood={mood} />
        </Svg>
        <Animated.View style={[{ position: 'absolute', left: 0, top: 0, width: size, height: size }, eyesStyle]} pointerEvents="none">
          <Animated.View style={[{ position: 'absolute', left: 63 * u, top: 86 * u }, blinkStyle]}>{eyeSvg(false)}</Animated.View>
          <Animated.View style={[{ position: 'absolute', left: 107 * u, top: 86 * u }, blinkStyle]}>{eyeSvg(true)}</Animated.View>
        </Animated.View>
        {mood === 'worried' && (
          <Animated.View style={[{ position: 'absolute', left: 150 * u, top: 62 * u }, sweatStyle]} pointerEvents="none">
            <Svg width={16 * u} height={22 * u} viewBox="0 0 16 22"><Path d="M8 0 C10 6 16 10 16 14 A8 8 0 0 1 0 14 C0 10 6 6 8 0 Z" fill="#7CC8FF" /><Circle cx={5} cy={14} r={2} fill="#fff" opacity={0.8} /></Svg>
          </Animated.View>
        )}
        {jar && <CoinJar u={u} />}
      </Animated.View>
      {sparkles && (<>
        <Sparkle x={4} y={44} s={20} delay={0} u={u} intense={mood === 'celebrate'} />
        <Sparkle x={168} y={30} s={24} delay={500} u={u} intense={mood === 'celebrate'} />
        <Sparkle x={180} y={110} s={14} delay={900} u={u} intense={mood === 'celebrate'} />
        {mood === 'celebrate' && <Sparkle x={0} y={130} s={16} delay={200} u={u} intense />}
      </>)}
      {mood === 'thinking' && <ThinkingDots u={u} />}
      {mood === 'sleepy' && <Zzz u={u} />}
      {mood === 'celebrate' && Array.from({ length: 16 }).map((_, i) => <ConfettiPiece key={i} p={confetti} i={i} u={u} />)}
    </Wrapper>
  );
}

function CoinJar({ u }: { u: number }) {
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 64 * u, top: 128 * u }}>
      <Svg width={72 * u} height={66 * u} viewBox="0 0 72 66">
        <Rect x={10} y={2} width={52} height={10} rx={4} fill="#E9A92A" />
        <Rect x={12} y={4} width={48} height={3} rx={1.5} fill="#FFE08A" />
        <Path d="M8 14 H64 Q70 14 70 22 V54 Q70 64 58 64 H14 Q2 64 2 54 V22 Q2 14 8 14 Z" fill="#E8FBFF" opacity={0.85} stroke="#BFE7EE" strokeWidth={2} />
        <Circle cx={22} cy={52} r={8} fill="#FFC845" stroke="#E9A92A" strokeWidth={2} />
        <Circle cx={40} cy={54} r={8} fill="#FFD465" stroke="#E9A92A" strokeWidth={2} />
        <Circle cx={54} cy={48} r={7} fill="#FFC845" stroke="#E9A92A" strokeWidth={2} />
        <Circle cx={32} cy={42} r={7} fill="#FFD465" stroke="#E9A92A" strokeWidth={2} />
        <Rect x={22} y={22} width={28} height={14} rx={7} fill="#FFB3C7" />
        <Circle cx={31} cy={29} r={1.6} fill="#1B2340" /><Circle cx={41} cy={29} r={1.6} fill="#1B2340" />
        <Ellipse cx={36} cy={31} rx={3} ry={2} fill="#FF8FAB" />
        <Rect x={8} y={18} width={5} height={30} rx={2.5} fill="#fff" opacity={0.8} />
      </Svg>
    </View>
  );
}

/** A soft speech bubble used next to Nemo. */
export function SpeechBubble({ text, style, tail = 'left' }: { text: string; style?: ViewStyle; tail?: 'left' | 'top' }) {
  return (
    <View style={[{ backgroundColor: '#fff', borderRadius: 22, paddingVertical: 14, paddingHorizontal: 18, borderWidth: 1, borderColor: '#F0E6DC' }, style]}>
      {tail === 'left' && <View style={{ position: 'absolute', left: -7, top: 22, width: 14, height: 14, backgroundColor: '#fff', transform: [{ rotate: '45deg' }], borderLeftWidth: 1, borderBottomWidth: 1, borderColor: '#F0E6DC' }} />}
      {tail === 'top' && <View style={{ position: 'absolute', top: -7, left: 40, width: 14, height: 14, backgroundColor: '#fff', transform: [{ rotate: '45deg' }], borderLeftWidth: 1, borderTopWidth: 1, borderColor: '#F0E6DC' }} />}
      <Text style={{ fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 16, lineHeight: 23, color: '#1B2340' }}>{text}</Text>
    </View>
  );
}
