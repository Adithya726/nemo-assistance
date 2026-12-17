import React, { useEffect, useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Animated, { FadeInDown, FadeInRight, FadeOutLeft } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Speech from 'expo-speech';
import { GazeArea, Nemo, NemoMood, SpeechBubble } from '../components/Nemo';
import { Button, Chip, Input, Press, ProgressBar, T, toast } from '../components/ui';
import { useAuth } from '../lib/auth';
import { api } from '../lib/api';
import { haptic } from '../lib/haptics';
import { colors, inr, parseAmount } from '../lib/theme';
import { VoiceButton } from '../components/VoiceButton';

type Q = {
  id: string; section: 'personal' | 'income' | 'expenses' | 'savings' | 'goals' | 'challenges' | 'statement';
  say: (p: any) => string; mood?: NemoMood; kind: 'text' | 'number' | 'choice' | 'multi' | 'expenses' | 'statement';
  key: string; placeholder?: string; options?: string[]; optional?: boolean; hint?: string;
};

const EXP_CATS = ['Rent', 'Food', 'Groceries', 'Transport', 'Bills', 'Shopping', 'Subscriptions', 'EMI'];
const QUESTIONS: Q[] = [
  { id: 'name', section: 'personal', kind: 'text', key: 'name', say: () => "First things first — what should I call you?", placeholder: 'Your name', mood: 'wave' },
  { id: 'age', section: 'personal', kind: 'number', key: 'age', say: p => `Nice to meet you, ${p.name || 'friend'}! How old are you?`, placeholder: 'e.g. 24' },
  { id: 'city', section: 'personal', kind: 'text', key: 'city', say: () => 'Which city do you live in? Costs differ a lot city to city.', placeholder: 'e.g. Bengaluru', optional: true },
  { id: 'occupation', section: 'personal', kind: 'choice', key: 'occupation', say: () => 'What do you do?', options: ['Student', 'Salaried', 'Self-employed', 'Freelancer', 'Business owner', 'Homemaker', 'Retired'] },
  { id: 'income', section: 'income', kind: 'number', key: 'incomeMonthly', say: () => 'How much money comes in each month, after tax? A rough number is fine.', placeholder: 'e.g. 50000', hint: 'Try "45k" or "1.2 lakh"', mood: 'thinking' },
  { id: 'sources', section: 'income', kind: 'multi', key: 'incomeSources', say: () => 'Where does it come from?', options: ['Salary', 'Freelance', 'Business', 'Pocket money', 'Rental', 'Investments', 'Other'] },
  { id: 'expenses', section: 'expenses', kind: 'expenses', key: 'expenses', say: () => 'Roughly how much goes to each of these in a month? Skip any that don\'t apply.', mood: 'thinking' },
  { id: 'savings', section: 'savings', kind: 'number', key: 'savings', say: () => 'How much do you have saved up right now? Bank + FDs + emergency money.', placeholder: 'e.g. 100000', optional: true },
  { id: 'debt', section: 'savings', kind: 'number', key: 'debt', say: () => 'Any loans or credit card dues? Enter the total you owe, or 0.', placeholder: '0 if none', optional: true, mood: 'happy' },
  { id: 'goalType', section: 'goals', kind: 'choice', key: 'goalType', say: () => "Now the fun part! What's your #1 money goal?", options: ['🛟 Emergency fund', '🏖️ Trip', '💻 Gadget', '🏠 Home', '🎓 Education', '💍 Wedding', '🚗 Vehicle', '📈 Investing'], mood: 'celebrate' },
  { id: 'goalAmount', section: 'goals', kind: 'number', key: 'goalAmount', say: p => `How much do you need for your ${String(p.goalType || 'goal').replace(/^\S+\s/, '').toLowerCase()}?`, placeholder: 'e.g. 60000', optional: true },
  { id: 'challenges', section: 'challenges', kind: 'multi', key: 'challenges', say: () => 'Last one! What makes money tricky for you? Pick all that fit — no judgement 💛', options: ['Food delivery', 'Impulse shopping', 'No budget', 'Irregular income', 'Too many subscriptions', 'Paying off debt', "Don't know where it goes"], mood: 'worried' },
  { id: 'statement', section: 'statement', kind: 'statement', key: 'statement', say: () => 'Want to give me a head start? Upload a bank statement and I\'ll sort your real spending. Totally optional!', optional: true, mood: 'happy' },
];

export default function Onboarding() {
  const { user, saveProfile } = useAuth();
  const params = useLocalSearchParams<{ review?: string }>();
  const [answers, setAnswers] = useState<Record<string, any>>(() => ({ ...(user?.profile || {}) }));
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<any>('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [voice, setVoice] = useState(false);
  const [review, setReview] = useState(false);
  const [returnToReview, setReturnToReview] = useState(false);

  // Resume where the user left off.
  useEffect(() => {
    const ob = user?.onboarding || {};
    if (params.review) { setStep(QUESTIONS.length - 1); setReview(true); return; }
    if (typeof ob.step === 'number' && ob.step > 0 && ob.step < QUESTIONS.length) {
      setStep(ob.step);
      toast(`Welcome back! Picking up where we left off.`, 'info');
    }
  }, []);

  const q = QUESTIONS[step];
  useEffect(() => {
    const v = answers[q.key];
    setDraft(q.kind === 'multi' ? (Array.isArray(v) ? v : []) : q.kind === 'expenses' ? { ...(v || {}) } : v === undefined || v === null ? '' : String(v));
    setError(null);
    if (voice) { Speech.stop(); Speech.speak(q.say(answers), { language: 'en-IN', rate: 1.0, pitch: 1.15 }); }
  }, [step, voice]);
  useEffect(() => () => { Speech.stop(); }, []);

  const progress = (step + (review ? 1 : 0)) / QUESTIONS.length;

  const validate = (): any | undefined => {
    if (q.kind === 'text') { const v = String(draft).trim(); if (!v && !q.optional) return setError('Tell me a little something here 🙂'); return v; }
    if (q.kind === 'number') {
      if (String(draft).trim() === '' && q.optional) return null;
      const n = parseAmount(String(draft));
      if (n === null || n < 0) return setError("I couldn't read that number. Try something like 45000 or 45k.");
      if (q.key === 'age' && (n < 10 || n > 100)) return setError('Hmm, that age looks off.');
      return n;
    }
    if (q.kind === 'choice') { if (!draft) return setError('Pick one to continue.'); return draft; }
    if (q.kind === 'multi') { if (!draft.length && !q.optional) return setError('Pick at least one.'); return draft; }
    if (q.kind === 'expenses') {
      const out: Record<string, number> = {};
      for (const [k, v] of Object.entries(draft as Record<string, string>)) { const n = parseAmount(String(v)); if (n) out[k] = n; }
      return out;
    }
    return null;
  };

  const persist = async (next: Record<string, any>, nextStep: number, done = false) => {
    const sectionDone = QUESTIONS[nextStep]?.section !== q.section || done;
    const ob: Record<string, any> = { step: nextStep };
    if (sectionDone) ob[q.section] = true;
    const { goalType, goalAmount, ...data } = next;
    try { await saveProfile({ ...data, goalType, goalAmount }, ob); }
    catch (e: any) { toast(e.message, 'error'); throw e; }
  };

  const goNext = async () => {
    if (q.kind === 'statement') return finish();
    const v = validate();
    if (v === undefined) { haptic.error(); return; }
    haptic.tap();
    const next = { ...answers, [q.key]: v };
    setAnswers(next);
    setSaving(true);
    try { await persist(next, step + 1); } catch { setSaving(false); return; }
    setSaving(false);
    if (returnToReview) { setReturnToReview(false); setReview(true); return; }
    setStep(s => Math.min(QUESTIONS.length - 1, s + 1));
  };
  const goBack = () => { if (review) { setReview(false); return; } if (step > 0) { haptic.select(); setStep(step - 1); } };

  const finish = async () => {
    setSaving(true);
    try {
      if (answers.goalType && answers.goalAmount && !user?.onboarding?.goalCreated) {
        const [emoji, ...rest] = String(answers.goalType).split(' ');
        const deadline = new Date(); deadline.setFullYear(deadline.getFullYear() + 1);
        await api('/goals', { body: { name: rest.join(' '), emoji, target: answers.goalAmount, deadline: deadline.toISOString().slice(0, 10) } });
      }
      if (answers.incomeMonthly) {
        await api('/budgets', { method: 'PUT', body: { category: 'overall', amount: Math.max(1000, Math.round((answers.incomeMonthly * 0.8) / 500) * 500) } }).catch(() => {});
      }
      await saveProfile(undefined, { completed: true, statement: true, goalCreated: true, step: QUESTIONS.length });
      haptic.success();
      router.replace('/home');
    } catch (e: any) { toast(e.message || 'Could not save. Try again.', 'error'); }
    finally { setSaving(false); }
  };

  const onVoiceText = (text: string) => {
    if (q.kind === 'text' || q.kind === 'number') setDraft(text.replace(/[.!]$/, ''));
    else if (q.kind === 'choice') { const m = q.options!.find(o => text.toLowerCase().includes(o.replace(/^\S+\s/, '').toLowerCase().split(' ')[0])); if (m) setDraft(m); else toast(`I heard "${text}" — tap an option instead?`, 'info'); }
    else if (q.kind === 'multi') { const ms = q.options!.filter(o => text.toLowerCase().includes(o.toLowerCase().split(' ')[0])); if (ms.length) setDraft(Array.from(new Set([...(draft as string[]), ...ms]))); }
  };

  const nemoLine = error ? error : review ? "Here's what I learned. Tap anything to fix it!" : q.say(answers);
  const mood: NemoMood = error ? 'worried' : review ? 'celebrate' : saving ? 'thinking' : q.mood || 'happy';

  return (
    <GazeArea>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
          <View style={{ paddingHorizontal: 20, paddingTop: 8, gap: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Press onPress={goBack} disabled={step === 0 && !review} accessibilityLabel="Back" style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: '#fff', borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' }}><T size={20} weight="bold">‹</T></Press>
              <View style={{ flex: 1 }}><ProgressBar value={progress} /></View>
              <Press onPress={() => { const v = !voice; setVoice(v); if (!v) Speech.stop(); toast(v ? 'Voice mode on — I\'ll read questions aloud. Tap the mic to answer.' : 'Voice mode off', 'info'); }}
                accessibilityLabel="Toggle voice mode" style={{ height: 40, paddingHorizontal: 12, borderRadius: 20, backgroundColor: voice ? colors.mintDeep : '#fff', borderWidth: 1, borderColor: voice ? colors.mintDeep : colors.line, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 4 }}>
                <T size={15}>{voice ? '🔊' : '🔈'}</T><T size={12} weight="bold" color={voice ? '#fff' : colors.sub}>Voice</T>
              </Press>
            </View>
            <T size={12} weight="bold" color={colors.sub}>{review ? 'ALL DONE' : `${q.section.toUpperCase()} · ${step + 1} OF ${QUESTIONS.length}`}</T>
          </View>
          <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 30, gap: 18 }} keyboardShouldPersistTaps="handled">
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
              <Nemo mood={voice && !review ? 'listening' : mood} size={104} />
              <Animated.View key={nemoLine} entering={FadeInDown.springify().damping(14)} style={{ flex: 1, marginTop: 8 }}>
                <SpeechBubble text={nemoLine} />
              </Animated.View>
            </View>
            {review ? <Review answers={answers} onEdit={i => { setReview(false); setReturnToReview(true); setStep(i); }} /> : (
              <Animated.View key={step} entering={FadeInRight.springify().damping(16)} exiting={FadeOutLeft.duration(150)} style={{ gap: 14 }}>
                <Answer q={q} draft={draft} setDraft={v => { setDraft(v); setError(null); }} onSubmit={goNext} />
                {q.hint ? <T size={13} color={colors.faint}>{q.hint}</T> : null}
                {voice && (q.kind === 'text' || q.kind === 'number' || q.kind === 'choice' || q.kind === 'multi') && <VoiceButton onText={onVoiceText} />}
              </Animated.View>
            )}
          </ScrollView>
          <View style={{ padding: 20, paddingTop: 0, gap: 10 }}>
            {review ? <Button title="Looks good — take me in!" icon="🚀" onPress={finish} loading={saving} />
              : q.kind === 'statement' ? (<>
                <Button title="Upload a statement" icon="📄" onPress={() => router.push('/statement?from=onboarding')} />
                <Button title="Skip for now" variant="ghost" onPress={() => setReview(true)} />
              </>) : (<>
                <Button title="Continue" onPress={goNext} loading={saving} />
                {q.optional ? <Button title="Skip" variant="ghost" small onPress={async () => { setDraft(q.kind === 'multi' ? [] : ''); const next = step + 1; try { await persist(answers, next); } catch { return; } setStep(next); }} /> : null}
              </>)}
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </GazeArea>
  );
}

function Answer({ q, draft, setDraft, onSubmit }: { q: Q; draft: any; setDraft: (v: any) => void; onSubmit: () => void }) {
  if (q.kind === 'text') return <Input autoFocus placeholder={q.placeholder} value={draft} onChangeText={setDraft} onSubmitEditing={onSubmit} returnKeyType="next" />;
  if (q.kind === 'number') {
    const n = parseAmount(String(draft));
    return (
      <View style={{ gap: 8 }}>
        <Input autoFocus prefix={q.key === 'age' ? undefined : '₹'} placeholder={q.placeholder} value={draft} onChangeText={setDraft} keyboardType={Platform.OS === 'web' ? 'default' : 'numeric'} onSubmitEditing={onSubmit} style={{ minHeight: 64 }} />
        {q.key !== 'age' && n ? <T size={14} weight="bold" color={colors.mintDeep}>= {inr(n)}</T> : null}
      </View>
    );
  }
  if (q.kind === 'choice' || q.kind === 'multi') {
    const sel = (o: string) => q.kind === 'choice' ? draft === o : (draft as string[]).includes(o);
    return (
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {q.options!.map((o, i) => (
          <Animated.View key={o} entering={FadeInDown.delay(i * 40)}>
            <Chip label={o} active={sel(o)} color={colors.mintDeep} onPress={() => setDraft(q.kind === 'choice' ? o : sel(o) ? (draft as string[]).filter(x => x !== o) : [...draft, o])} />
          </Animated.View>
        ))}
      </View>
    );
  }
  if (q.kind === 'expenses') {
    const total = Object.values(draft as Record<string, string>).reduce((s: number, v) => s + (parseAmount(String(v)) || 0), 0);
    return (
      <View style={{ gap: 10 }}>
        {EXP_CATS.map(c => (
          <View key={c} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <T size={15} weight="semibold" style={{ width: 110 }}>{c}</T>
            <View style={{ flex: 1 }}><Input prefix="₹" placeholder="0" value={draft[c] ? String(draft[c]) : ''} onChangeText={v => setDraft({ ...draft, [c]: v })} keyboardType={Platform.OS === 'web' ? 'default' : 'numeric'} style={{ minHeight: 48 }} /></View>
          </View>
        ))}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', backgroundColor: colors.mintSoft, padding: 14, borderRadius: 16 }}>
          <T weight="bold" color={colors.mintDark}>Monthly total</T><T weight="extrabold" color={colors.mintDark}>{inr(total)}</T>
        </View>
      </View>
    );
  }
  return (
    <View style={{ backgroundColor: '#fff', borderRadius: 24, padding: 20, gap: 8, borderWidth: 1, borderColor: colors.line }}>
      <T size={15} weight="bold">What happens to my statement?</T>
      <T size={14} color={colors.sub} style={{ lineHeight: 21 }}>• I read dates, descriptions and amounts{'\n'}• You review every transaction before saving{'\n'}• PDF (text) and CSV from most Indian banks work</T>
    </View>
  );
}

function Review({ answers, onEdit }: { answers: Record<string, any>; onEdit: (i: number) => void }) {
  const fmt = (q: Q) => {
    const v = answers[q.key];
    if (v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length)) return 'Skipped';
    if (q.kind === 'number') return q.key === 'age' ? String(v) : inr(v);
    if (q.kind === 'multi') return v.join(', ');
    if (q.kind === 'expenses') return inr(Object.values(v as Record<string, number>).reduce((s, x) => s + x, 0)) + '/month';
    return String(v);
  };
  const labels: Record<string, string> = { name: 'Name', age: 'Age', city: 'City', occupation: 'Work', income: 'Monthly income', sources: 'Income from', expenses: 'Expenses', savings: 'Savings', debt: 'Debt', goalType: 'Top goal', goalAmount: 'Goal amount', challenges: 'Challenges' };
  return (
    <View style={{ backgroundColor: '#fff', borderRadius: 24, paddingHorizontal: 18, borderWidth: 1, borderColor: colors.line }}>
      {QUESTIONS.filter(q => q.kind !== 'statement').map((q, i) => (
        <Press key={q.id} onPress={() => onEdit(QUESTIONS.indexOf(q))} haptics="select" style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 14, borderTopWidth: i ? 1 : 0, borderColor: colors.line, gap: 10 }}>
          <T size={14} color={colors.sub} style={{ width: 120 }}>{labels[q.id]}</T>
          <T size={14} weight="bold" style={{ flex: 1 }} numberOfLines={2}>{fmt(q)}</T>
          <T size={13} weight="bold" color={colors.mintDeep}>Edit</T>
        </Press>
      ))}
    </View>
  );
}
