import React, { useEffect, useState } from 'react';
import { Platform, ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';
import Animated, { FadeIn, FadeInDown, Layout } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Nemo, NemoMood, SpeechBubble } from '../components/Nemo';
import { Button, Card, CatIcon, Chip, Input, Press, ProgressBar, ScreenHeader, Sheet, T, Tag, toast } from '../components/ui';
import { api, ParsedTx } from '../lib/api';
import { dataChanged } from '../lib/auth';
import { haptic } from '../lib/haptics';
import { handleBudgetAlerts } from '../lib/notifications';
import { colors, dateLabel, EXPENSE_CATEGORIES, INCOME_CATEGORIES, inr } from '../lib/theme';

type Phase = 'pick' | 'preview' | 'uploading' | 'review' | 'saving' | 'done' | 'error';
const STEPS = ['Uploading securely', 'Reading pages', 'Finding transactions', 'Sorting categories'];

export default function Statement() {
  const { from } = useLocalSearchParams<{ from?: string }>();
  const [phase, setPhase] = useState<Phase>('pick');
  const [file, setFile] = useState<DocumentPicker.DocumentPickerAsset | null>(null);
  const [error, setError] = useState('');
  const [items, setItems] = useState<ParsedTx[]>([]);
  const [stepIdx, setStepIdx] = useState(0);
  const [editing, setEditing] = useState<ParsedTx | null>(null);
  const [result, setResult] = useState<{ inserted: number; skipped: number } | null>(null);

  useEffect(() => {
    if (phase !== 'uploading') return;
    setStepIdx(0);
    const id = setInterval(() => setStepIdx(i => Math.min(STEPS.length - 1, i + 1)), 700);
    return () => clearInterval(id);
  }, [phase]);

  const pick = async () => {
    const r = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'text/csv', 'text/comma-separated-values', 'application/vnd.ms-excel', 'text/plain'], copyToCacheDirectory: true });
    if (r.canceled || !r.assets?.[0]) return;
    const a = r.assets[0];
    if (a.size && a.size > 10 * 1024 * 1024) { setError('That file is over 10 MB. Try a single month.'); setPhase('error'); return; }
    setFile(a); setPhase('preview'); haptic.tap();
  };

  const upload = async () => {
    if (!file) return;
    setPhase('uploading');
    const form = new FormData();
    if (Platform.OS === 'web' && (file as any).file) form.append('file', (file as any).file, file.name);
    else form.append('file', { uri: file.uri, name: file.name, type: file.mimeType || 'application/pdf' } as any);
    try {
      const [r] = await Promise.all([api<{ transactions: ParsedTx[] }>('/statements/upload', { form, timeout: 60000 }), new Promise(res => setTimeout(res, 2200))]);
      setItems(r.transactions); setPhase('review'); haptic.success();
    } catch (e: any) { setError(e.message); setPhase('error'); haptic.error(); }
  };

  const confirm = async () => {
    setPhase('saving');
    try {
      const r = await api<{ inserted: number; skipped: number; alerts: any[] }>('/statements/confirm', { body: { transactions: items.map(({ tempId, ...t }) => t) } });
      setResult(r); setPhase('done'); haptic.success(); dataChanged();
      handleBudgetAlerts(r.alerts);
    } catch (e: any) { toast(e.message, 'error'); setPhase('review'); }
  };

  const leave = () => { if (from === 'onboarding') router.replace('/onboarding?review=1'); else if (router.canGoBack()) router.back(); else router.replace('/money'); };
  const income = items.filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0);
  const expense = items.filter(t => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
  const mood: NemoMood = phase === 'error' ? 'worried' : phase === 'uploading' || phase === 'saving' ? 'thinking' : phase === 'done' ? 'celebrate' : phase === 'review' ? 'happy' : 'wave';
  const line = {
    pick: 'Drop in a PDF or CSV statement from your bank. I\'ll find every transaction for you.',
    preview: 'Got it! Ready when you are.',
    uploading: `${STEPS[stepIdx]}…`,
    review: `I found ${items.length} transactions. Check them over — tap any to fix it.`,
    saving: 'Saving your transactions…',
    done: result ? `Done! Added ${result.inserted} transactions${result.skipped ? ` (skipped ${result.skipped} duplicates)` : ''}. 🎉` : 'Done!',
    error: error,
  }[phase];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ paddingHorizontal: 20 }}><ScreenHeader title="Import statement" onBack={leave} /></View>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 16, paddingBottom: 140 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Nemo mood={mood} size={96} />
          <Animated.View key={line} entering={FadeIn} style={{ flex: 1 }}><SpeechBubble text={line} /></Animated.View>
        </View>

        {(phase === 'pick' || phase === 'error') && (
          <Animated.View entering={FadeInDown}>
            <Press onPress={pick} scaleTo={0.98} style={{ borderWidth: 2, borderStyle: 'dashed', borderColor: phase === 'error' ? colors.coral : colors.mint, borderRadius: 28, padding: 30, alignItems: 'center', gap: 8, backgroundColor: phase === 'error' ? colors.coralSoft : colors.mintSoft }}>
              <T size={40}>📄</T>
              <T size={17} weight="extrabold">{phase === 'error' ? 'Try another file' : 'Choose a statement'}</T>
              <T size={13} color={colors.sub} center>PDF or CSV · up to 10 MB{'\n'}HDFC, ICICI, SBI, Axis, Kotak and most banks</T>
            </Press>
            <T size={12} color={colors.faint} center style={{ marginTop: 12 }}>🔒 Password-protected PDFs need to be unlocked first. Scanned images can't be read.</T>
          </Animated.View>
        )}

        {phase === 'preview' && file && (
          <Animated.View entering={FadeInDown}>
            <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              <View style={{ width: 52, height: 60, borderRadius: 10, backgroundColor: colors.coralSoft, alignItems: 'center', justifyContent: 'center' }}><T size={13} weight="extrabold" color={colors.coral}>{file.name.split('.').pop()?.toUpperCase()}</T></View>
              <View style={{ flex: 1 }}>
                <T weight="bold" numberOfLines={1}>{file.name}</T>
                <T size={13} color={colors.sub}>{file.size ? `${(file.size / 1024).toFixed(0)} KB` : 'Ready to read'}</T>
              </View>
              <Press onPress={() => { setFile(null); setPhase('pick'); }}><T weight="bold" color={colors.sub}>Change</T></Press>
            </Card>
          </Animated.View>
        )}

        {phase === 'uploading' && (
          <Card style={{ gap: 14 }}>
            {STEPS.map((s, i) => (
              <View key={s} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, opacity: i <= stepIdx ? 1 : 0.4 }}>
                <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: i < stepIdx ? colors.mintDeep : i === stepIdx ? colors.goldSoft : colors.cardAlt, alignItems: 'center', justifyContent: 'center' }}>
                  <T size={12} weight="bold" color={i < stepIdx ? '#fff' : colors.text}>{i < stepIdx ? '✓' : i + 1}</T>
                </View>
                <T weight={i === stepIdx ? 'bold' : 'medium'}>{s}</T>
              </View>
            ))}
            <ProgressBar value={(stepIdx + 1) / STEPS.length} />
          </Card>
        )}

        {(phase === 'review' || phase === 'saving') && (
          <>
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <Card style={{ flex: 1 }}><T size={12} color={colors.sub} weight="bold">MONEY IN</T><T size={20} weight="extrabold" color={colors.mintDeep}>{inr(income)}</T></Card>
              <Card style={{ flex: 1 }}><T size={12} color={colors.sub} weight="bold">MONEY OUT</T><T size={20} weight="extrabold" color={colors.coral}>{inr(expense)}</T></Card>
            </View>
            {items.map((t, i) => (
              <Animated.View key={t.tempId} entering={FadeInDown.delay(Math.min(i, 12) * 35)} layout={Layout.springify()}>
                <Card onPress={() => setEditing(t)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 }}>
                  <CatIcon category={t.category} />
                  <View style={{ flex: 1 }}>
                    <T weight="bold" numberOfLines={1}>{t.description}</T>
                    <View style={{ flexDirection: 'row', gap: 6, marginTop: 3, alignItems: 'center' }}><T size={12} color={colors.sub}>{dateLabel(t.date)}</T><Tag text={t.category} color={colors.mintDark} bg={colors.mintSoft} /></View>
                  </View>
                  <T weight="extrabold" color={t.type === 'income' ? colors.mintDeep : colors.text}>{t.type === 'income' ? '+' : '−'}{inr(t.amount).replace('₹', '₹')}</T>
                  <Press onPress={() => { haptic.tap(); setItems(items.filter(x => x.tempId !== t.tempId)); }} accessibilityLabel="Remove" style={{ padding: 4 }}><T size={16} color={colors.faint}>✕</T></Press>
                </Card>
              </Animated.View>
            ))}
          </>
        )}
        {phase === 'done' && <Animated.View entering={FadeInDown}><Card style={{ alignItems: 'center', gap: 6 }}><T size={40}>🎉</T><T size={18} weight="extrabold">All set!</T><T color={colors.sub} center>Your dashboard and insights now use these real numbers.</T></Card></Animated.View>}
      </ScrollView>

      <View style={{ position: 'absolute', left: 20, right: 20, bottom: 24, gap: 8 }}>
        {phase === 'preview' && <Button title="Read my statement" icon="✨" onPress={upload} />}
        {(phase === 'review' || phase === 'saving') && <Button title={`Save ${items.length} transactions`} onPress={confirm} loading={phase === 'saving'} disabled={!items.length} />}
        {phase === 'done' && <Button title={from === 'onboarding' ? 'Continue' : 'Back to Money'} onPress={leave} />}
        {phase === 'error' && file && <Button title="Retry upload" variant="secondary" onPress={upload} />}
      </View>

      <Sheet visible={!!editing} onClose={() => setEditing(null)} title="Edit transaction">
        {editing && <EditParsed t={editing} onSave={u => { setItems(items.map(x => x.tempId === u.tempId ? u : x)); setEditing(null); haptic.success(); }} />}
      </Sheet>
    </SafeAreaView>
  );
}

function EditParsed({ t, onSave }: { t: ParsedTx; onSave: (t: ParsedTx) => void }) {
  const [d, setD] = useState({ ...t, amount: String(t.amount) as any });
  const cats = d.type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  return (
    <View style={{ gap: 14 }}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Chip label="Expense" active={d.type === 'expense'} color={colors.coral} onPress={() => setD({ ...d, type: 'expense', category: 'Other' })} />
        <Chip label="Income" active={d.type === 'income'} color={colors.mintDeep} onPress={() => setD({ ...d, type: 'income', category: 'Other Income' })} />
      </View>
      <Input label="Description" value={d.description} onChangeText={v => setD({ ...d, description: v })} />
      <Input label="Amount" prefix="₹" value={String(d.amount)} keyboardType="numeric" onChangeText={v => setD({ ...d, amount: v as any })} />
      <T size={13} weight="semibold" color={colors.sub}>Category</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{cats.map(c => <Chip key={c} label={c} active={d.category === c} onPress={() => setD({ ...d, category: c })} />)}</View>
      <Button title="Save" onPress={() => { const n = Number(String(d.amount).replace(/,/g, '')); if (!(n > 0)) { toast('Enter a valid amount', 'error'); return; } onSave({ ...d, amount: n }); }} />
    </View>
  );
}
