import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, TextInputProps, TextStyle, View, ViewStyle, KeyboardAvoidingView, Platform } from 'react-native';
import Animated, { Easing, FadeIn, FadeOut, SlideInDown, cancelAnimation, useAnimatedProps, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import Svg, { Circle, G } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, fonts, radius, shadow, catMeta } from '../lib/theme';
import { haptic } from '../lib/haptics';
import { Nemo, NemoMood } from './Nemo';

/* ---------- Text ---------- */
type TProps = { children: React.ReactNode; style?: TextStyle | TextStyle[]; numberOfLines?: number; size?: number; weight?: keyof typeof fonts; color?: string; center?: boolean };
export function T({ children, style, numberOfLines, size = 15, weight = 'medium', color = colors.text, center }: TProps) {
  return <Text numberOfLines={numberOfLines} style={[{ fontFamily: fonts[weight], fontSize: size, color, textAlign: center ? 'center' : undefined, letterSpacing: size >= 24 ? -0.5 : 0 }, style as any]}>{children}</Text>;
}

/* ---------- Pressable with spring scale ---------- */
export function Press({ children, onPress, style, haptics = 'tap', disabled, scaleTo = 0.96, accessibilityLabel, onLongPress }: { children: React.ReactNode; onPress?: () => void; style?: ViewStyle | ViewStyle[]; haptics?: 'tap' | 'medium' | 'select' | 'none'; disabled?: boolean; scaleTo?: number; accessibilityLabel?: string; onLongPress?: () => void }) {
  const s = useSharedValue(1);
  const st = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} disabled={disabled} onLongPress={onLongPress}
      onPressIn={() => { s.value = withSpring(scaleTo, { damping: 15, stiffness: 400 }); }}
      onPressOut={() => { s.value = withSpring(1, { damping: 12, stiffness: 300 }); }}
      onPress={() => { if (haptics !== 'none') haptic[haptics](); onPress?.(); }}>
      <Animated.View style={[st, style as any, disabled && { opacity: 0.5 }]}>{children}</Animated.View>
    </Pressable>
  );
}

/* ---------- Button ---------- */
export function Button({ title, onPress, variant = 'primary', loading, disabled, icon, style, small }: { title: string; onPress?: () => void; variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'dark'; loading?: boolean; disabled?: boolean; icon?: string; style?: ViewStyle; small?: boolean }) {
  const bg = { primary: colors.mintDeep, secondary: colors.mintSoft, ghost: 'transparent', danger: colors.coralSoft, dark: colors.navy }[variant];
  const fg = { primary: '#fff', secondary: colors.mintDark, ghost: colors.sub, danger: colors.danger, dark: '#fff' }[variant];
  return (
    <Press onPress={onPress} disabled={disabled || loading} haptics="medium" style={[{ backgroundColor: bg, borderRadius: radius.pill, height: small ? 42 : 56, paddingHorizontal: small ? 18 : 24, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8 }, variant === 'primary' ? shadow(2) : {}, style || {}]}>
      {loading ? <ActivityIndicator color={fg} /> : (<>
        {icon ? <T size={small ? 15 : 17}>{icon}</T> : null}
        <T weight="bold" size={small ? 14 : 16} color={fg}>{title}</T>
      </>)}
    </Press>
  );
}

/* ---------- Card ---------- */
export function Card({ children, style, onPress }: { children: React.ReactNode; style?: ViewStyle | ViewStyle[]; onPress?: () => void }) {
  const base = [{ backgroundColor: colors.card, borderRadius: radius.lg, padding: 18 }, shadow(1), style as any];
  if (onPress) return <Press onPress={onPress} style={base} scaleTo={0.98}>{children}</Press>;
  return <View style={base}>{children}</View>;
}

/* ---------- Input ---------- */
export function Input({ label, error, style, prefix, ...rest }: TextInputProps & { label?: string; error?: string | null; prefix?: string }) {
  const [focus, setFocus] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      {label ? <T size={13} weight="semibold" color={colors.sub}>{label}</T> : null}
      <View style={[{ flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 18, borderWidth: 1.5, borderColor: error ? colors.coral : focus ? colors.mint : colors.line, paddingHorizontal: 16, minHeight: 54 }, style as any]}>
        {prefix ? <T size={18} weight="bold" color={colors.sub} style={{ marginRight: 6 }}>{prefix}</T> : null}
        <TextInput placeholderTextColor={colors.faint} {...rest} onFocus={e => { setFocus(true); rest.onFocus?.(e); }} onBlur={e => { setFocus(false); rest.onBlur?.(e); }}
          style={[{ flex: 1, fontFamily: fonts.semibold, fontSize: 16, color: colors.text, paddingVertical: 14 }, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : null]} />
      </View>
      {error ? <Animated.View entering={FadeIn}><T size={13} color={colors.danger}>{error}</T></Animated.View> : null}
    </View>
  );
}

/* ---------- Chip ---------- */
export function Chip({ label, active, onPress, icon, color }: { label: string; active?: boolean; onPress?: () => void; icon?: string; color?: string }) {
  return (
    <Press onPress={onPress} haptics="select" style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, height: 38, borderRadius: 99, backgroundColor: active ? (color || colors.navy) : '#fff', borderWidth: 1, borderColor: active ? (color || colors.navy) : colors.line }}>
      {icon ? <T size={14}>{icon}</T> : null}
      <T size={13} weight="semibold" color={active ? '#fff' : colors.text}>{label}</T>
    </Press>
  );
}

export function Segmented<K extends string>({ options, value, onChange }: { options: { key: K; label: string }[]; value: K; onChange: (k: K) => void }) {
  const [w, setW] = useState(0);
  const idx = Math.max(0, options.findIndex(o => o.key === value));
  const x = useSharedValue(0);
  useEffect(() => { x.value = withSpring(idx * (w / options.length), { damping: 18, stiffness: 220 }); }, [idx, w]);
  const st = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <View onLayout={e => setW(e.nativeEvent.layout.width - 8)} style={{ flexDirection: 'row', backgroundColor: colors.cardAlt, borderRadius: 99, padding: 4 }}>
      {w > 0 && <Animated.View style={[{ position: 'absolute', top: 4, left: 4, bottom: 4, width: w / options.length, borderRadius: 99, backgroundColor: '#fff' }, shadow(1), st]} />}
      {options.map(o => (
        <Pressable key={o.key} onPress={() => { haptic.select(); onChange(o.key); }} style={{ flex: 1, height: 38, alignItems: 'center', justifyContent: 'center' }}>
          <T size={14} weight={o.key === value ? 'bold' : 'semibold'} color={o.key === value ? colors.text : colors.sub}>{o.label}</T>
        </Pressable>
      ))}
    </View>
  );
}

/* ---------- Skeleton ---------- */
export function Skeleton({ w = '100%', h = 16, r = 10, style }: { w?: number | string; h?: number; r?: number; style?: ViewStyle }) {
  const v = useSharedValue(0);
  useEffect(() => { v.value = withRepeat(withTiming(1, { duration: 900, easing: Easing.inOut(Easing.ease) }), -1, true); return () => cancelAnimation(v); }, []);
  const st = useAnimatedStyle(() => ({ opacity: 0.45 + v.value * 0.45 }));
  return <Animated.View style={[{ width: w as any, height: h, borderRadius: r, backgroundColor: '#F1E5D9' }, st, style]} />;
}

/* ---------- Progress ---------- */
export function ProgressBar({ value, color = colors.mintDeep, height = 10, track = '#F3EAE1' }: { value: number; color?: string; height?: number; track?: string }) {
  const v = useSharedValue(0);
  useEffect(() => { v.value = withDelay(150, withSpring(Math.max(0, Math.min(1, value)), { damping: 18, stiffness: 90 })); }, [value]);
  const st = useAnimatedStyle(() => ({ width: `${v.value * 100}%` }));
  return (
    <View style={{ height, backgroundColor: track, borderRadius: 99, overflow: 'hidden' }}>
      <Animated.View style={[{ height, borderRadius: 99, backgroundColor: color }, st]} />
    </View>
  );
}

const ACircle = Animated.createAnimatedComponent(Circle);
export function Ring({ value, size = 76, stroke = 9, color = colors.mintDeep, children, track = '#F3EAE1' }: { value: number; size?: number; stroke?: number; color?: string; children?: React.ReactNode; track?: string }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = useSharedValue(0);
  useEffect(() => { v.value = withDelay(200, withTiming(Math.max(0, Math.min(1, value)), { duration: 1100, easing: Easing.out(Easing.cubic) })); }, [value]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: c * (1 - v.value) }));
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <G rotation={-90} origin={`${size / 2}, ${size / 2}`}>
          <Circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={stroke} fill="none" />
          <ACircle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={`${c} ${c}`} animatedProps={props} />
        </G>
      </Svg>
      {children}
    </View>
  );
}

/* ---------- Donut ---------- */
export function Donut({ data, size = 150, stroke = 22, children }: { data: { value: number; color: string }[]; size?: number; stroke?: number; children?: React.ReactNode }) {
  const total = data.reduce((s, d) => s + d.value, 0) || 1;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = useSharedValue(0);
  useEffect(() => { v.value = 0; v.value = withTiming(1, { duration: 1000, easing: Easing.out(Easing.cubic) }); }, [total]);
  let acc = 0;
  const gap = data.length > 1 ? 3 : 0;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <G rotation={-90} origin={`${size / 2}, ${size / 2}`}>
          <Circle cx={size / 2} cy={size / 2} r={r} stroke="#F3EAE1" strokeWidth={stroke} fill="none" />
          {data.map((d, i) => {
            const len = (d.value / total) * c;
            const off = acc; acc += len;
            return <DonutSeg key={i} c={c} r={r} size={size} stroke={stroke} len={Math.max(0, len - gap)} offset={off} color={d.color} progress={v} />;
          })}
        </G>
      </Svg>
      {children}
    </View>
  );
}
function DonutSeg({ c, r, size, stroke, len, offset, color, progress }: any) {
  const props = useAnimatedProps(() => ({ strokeDasharray: [len * progress.value, c], strokeDashoffset: -offset * progress.value } as any));
  return <ACircle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} fill="none" animatedProps={props} />;
}

/* ---------- States ---------- */
export function EmptyState({ title, body, mood = 'happy', action, onAction }: { title: string; body?: string; mood?: NemoMood; action?: string; onAction?: () => void }) {
  return (
    <Animated.View entering={FadeIn.duration(400)} style={{ alignItems: 'center', paddingVertical: 28, paddingHorizontal: 20, gap: 10 }}>
      <Nemo mood={mood} size={120} />
      <T size={18} weight="bold" center>{title}</T>
      {body ? <T size={14} color={colors.sub} center style={{ lineHeight: 21 }}>{body}</T> : null}
      {action ? <Button title={action} onPress={onAction} small style={{ marginTop: 6 }} /> : null}
    </Animated.View>
  );
}
export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return <EmptyState mood="worried" title="Oops, something slipped" body={message} action={onRetry ? 'Try again' : undefined} onAction={onRetry} />;
}

/* ---------- Sheet (bottom modal) ---------- */
export function Sheet({ visible, onClose, title, children }: { visible: boolean; onClose: () => void; title?: string; children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      {visible && (
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: 'flex-end' }}>
          <Animated.View entering={FadeIn.duration(200)} exiting={FadeOut} style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(27,35,64,0.35)' }]}>
            <Pressable style={{ flex: 1 }} onPress={onClose} />
          </Animated.View>
          <Animated.View entering={SlideInDown.springify().damping(18)} style={{ backgroundColor: colors.bg, borderTopLeftRadius: 30, borderTopRightRadius: 30, paddingHorizontal: 20, paddingTop: 10, paddingBottom: insets.bottom + 20, maxHeight: '90%' }}>
            <View style={{ alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: colors.line, marginBottom: 12 }} />
            {title ? <T size={20} weight="extrabold" style={{ marginBottom: 14 }}>{title}</T> : null}
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>{children}</ScrollView>
          </Animated.View>
        </KeyboardAvoidingView>
      )}
    </Modal>
  );
}

/* ---------- Toast ---------- */
type ToastMsg = { id: number; text: string; kind: 'success' | 'error' | 'info' | 'warn' };
const toastSubs = new Set<(t: ToastMsg) => void>();
export const toast = (text: string, kind: ToastMsg['kind'] = 'success') => { const m = { id: Date.now(), text, kind }; toastSubs.forEach(s => s(m)); };
export function ToastHost() {
  const [msg, setMsg] = useState<ToastMsg | null>(null);
  const insets = useSafeAreaInsets();
  useEffect(() => {
    const s = (m: ToastMsg) => { setMsg(m); if (m.kind === 'error') haptic.error(); else if (m.kind === 'warn') haptic.warning(); };
    toastSubs.add(s); return () => { toastSubs.delete(s); };
  }, []);
  useEffect(() => { if (!msg) return; const t = setTimeout(() => setMsg(null), 3200); return () => clearTimeout(t); }, [msg]);
  if (!msg) return null;
  const mood: NemoMood = msg.kind === 'error' || msg.kind === 'warn' ? 'worried' : msg.kind === 'success' ? 'celebrate' : 'happy';
  return (
    <Animated.View key={msg.id} entering={SlideInDown.springify().damping(16)} exiting={FadeOut} pointerEvents="box-none" style={{ position: 'absolute', left: 16, right: 16, top: insets.top + 8, zIndex: 999 }}>
      <Pressable onPress={() => setMsg(null)} style={[{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: msg.kind === 'error' ? '#FFF0EE' : msg.kind === 'warn' ? colors.goldSoft : '#fff', borderRadius: 22, padding: 10, paddingRight: 16, borderWidth: 1, borderColor: msg.kind === 'error' ? '#FFD3CD' : colors.line }, shadow(3)]}>
        <Nemo mood={mood} size={44} interactive={false} sparkles={false} />
        <T size={14} weight="semibold" style={{ flex: 1 }}>{msg.text}</T>
      </Pressable>
    </Animated.View>
  );
}

/* ---------- Misc ---------- */
export function CatIcon({ category, size = 42 }: { category: string; size?: number }) {
  const m = catMeta(category);
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.36, backgroundColor: m.color + '26', alignItems: 'center', justifyContent: 'center' }}>
      <T size={size * 0.45}>{m.icon}</T>
    </View>
  );
}
export function Tag({ text, color = colors.gold, bg = colors.goldSoft }: { text: string; color?: string; bg?: string }) {
  return <View style={{ backgroundColor: bg, borderRadius: 99, paddingHorizontal: 8, paddingVertical: 3, alignSelf: 'flex-start' }}><T size={11} weight="bold" color={color}>{text}</T></View>;
}
export function SectionTitle({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 26, marginBottom: 12 }}>
      <T size={18} weight="extrabold">{title}</T>
      {action ? <Press onPress={onAction} haptics="select"><T size={14} weight="bold" color={colors.mintDeep}>{action}</T></Press> : null}
    </View>
  );
}
export function GradientCard({ children, style, colors: c = ['#2FD3B0', '#16A88A'] }: { children: React.ReactNode; style?: ViewStyle; colors?: [string, string, ...string[]] }) {
  return (
    <View style={[{ borderRadius: radius.xl, overflow: 'hidden' }, shadow(3), style]}>
      <LinearGradient colors={c} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ padding: 22 }}>{children}</LinearGradient>
    </View>
  );
}
export function ScreenHeader({ title, subtitle, right, onBack }: { title: string; subtitle?: string; right?: React.ReactNode; onBack?: () => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 }}>
      {onBack ? <Press onPress={onBack} style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.line }} accessibilityLabel="Back"><T size={20} weight="bold">‹</T></Press> : null}
      <View style={{ flex: 1 }}>
        <T size={26} weight="extrabold">{title}</T>
        {subtitle ? <T size={14} color={colors.sub}>{subtitle}</T> : null}
      </View>
      {right}
    </View>
  );
}
export function IconButton({ icon, onPress, label, bg = '#fff' }: { icon: string; onPress?: () => void; label: string; bg?: string }) {
  return (
    <Press onPress={onPress} accessibilityLabel={label} style={[{ width: 44, height: 44, borderRadius: 22, backgroundColor: bg, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.line }]}>
      <T size={19}>{icon}</T>
    </Press>
  );
}
