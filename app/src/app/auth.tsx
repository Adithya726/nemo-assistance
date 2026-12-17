import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Animated, { FadeInDown, FadeInUp } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GazeArea, Nemo, NemoMood, SpeechBubble } from '../components/Nemo';
import { Button, Input, Press, Segmented, T } from '../components/ui';
import { useAuth } from '../lib/auth';
import { haptic } from '../lib/haptics';
import { colors } from '../lib/theme';

export default function Auth() {
  const params = useLocalSearchParams<{ mode?: string }>();
  const [mode, setMode] = useState<'signup' | 'login'>(params.mode === 'login' ? 'login' : 'signup');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [loading, setLoading] = useState(false);
  const [focus, setFocus] = useState<string | null>(null);
  const [mood, setMood] = useState<NemoMood | null>(null);
  const { login, signup } = useAuth();

  const nemoMood: NemoMood = mood || (focus === 'password' ? 'sleepy' : focus ? 'listening' : 'wave');
  const line = mood === 'worried' ? (errors.form || 'Hmm, something needs fixing below.')
    : mood === 'celebrate' ? "Yay! Let's go 🎉"
      : focus === 'password' ? "I'm not peeking, promise!"
        : mode === 'signup' ? "Let's make you an account. It takes 20 seconds!" : 'Welcome back! I missed you.';

  const submit = async (demo = false) => {
    const e: Record<string, string | null> = {};
    const em = demo ? 'demo@nemo.app' : email.trim();
    const pw = demo ? 'demo1234' : password;
    if (!demo) {
      if (mode === 'signup' && !name.trim()) e.name = 'What should I call you?';
      if (!/^\S+@\S+\.\S+$/.test(em)) e.email = 'That email looks off.';
      if (pw.length < 6) e.password = 'At least 6 characters, please.';
    }
    setErrors(e);
    if (Object.values(e).some(Boolean)) { setMood('worried'); haptic.error(); return; }
    setLoading(true); setMood('thinking');
    try {
      const u = mode === 'signup' && !demo ? await signup(name.trim(), em, pw) : await login(em, pw);
      setMood('celebrate'); haptic.success();
      setTimeout(() => router.replace(u.onboarding?.completed ? '/home' : '/onboarding'), 700);
    } catch (err: any) {
      setErrors({ form: err.message }); setMood('worried'); haptic.error();
    } finally { setLoading(false); }
  };

  return (
    <GazeArea>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
          <ScrollView contentContainerStyle={{ padding: 24, paddingTop: 12, gap: 16 }} keyboardShouldPersistTaps="handled">
            <Animated.View entering={FadeInDown.springify()} style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              <Nemo mood={nemoMood} size={110} />
              <SpeechBubble text={line} style={{ flex: 1 }} />
            </Animated.View>
            <T size={30} weight="extrabold" style={{ marginTop: 8 }}>{mode === 'signup' ? 'Create your account' : 'Log in'}</T>
            <Segmented options={[{ key: 'signup', label: 'Sign up' }, { key: 'login', label: 'Log in' }]} value={mode} onChange={k => { setMode(k); setErrors({}); setMood(null); }} />
            <Animated.View entering={FadeInUp.delay(100)} style={{ gap: 14 }}>
              {mode === 'signup' && <Input label="Your name" placeholder="Aarav" value={name} onChangeText={setName} error={errors.name} onFocus={() => { setFocus('name'); setMood(null); }} onBlur={() => setFocus(null)} autoCapitalize="words" />}
              <Input label="Email" placeholder="you@example.com" value={email} onChangeText={setEmail} error={errors.email} keyboardType="email-address" autoCapitalize="none" autoComplete="email" onFocus={() => { setFocus('email'); setMood(null); }} onBlur={() => setFocus(null)} />
              <Input label="Password" placeholder="••••••" value={password} onChangeText={setPassword} error={errors.password} secureTextEntry onFocus={() => { setFocus('password'); setMood(null); }} onBlur={() => setFocus(null)} onSubmitEditing={() => submit()} />
              {errors.form ? <View style={{ backgroundColor: colors.coralSoft, padding: 12, borderRadius: 14 }}><T size={14} weight="semibold" color={colors.danger}>{errors.form}</T></View> : null}
              <Button title={mode === 'signup' ? 'Create account' : 'Log in'} onPress={() => submit()} loading={loading} style={{ marginTop: 6 }} />
              <Press onPress={() => submit(true)} style={{ alignSelf: 'center', padding: 10 }}>
                <T weight="bold" color={colors.mintDeep}>✨ Try the demo account</T>
              </Press>
            </Animated.View>
            <T size={12} color={colors.faint} center>Your data stays on your Nemo server. We never sell it.</T>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </GazeArea>
  );
}
