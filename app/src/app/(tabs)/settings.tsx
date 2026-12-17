import React, { useEffect, useState } from 'react';
import { Platform, ScrollView, Switch, View } from 'react-native';
import { router } from 'expo-router';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Nemo } from '../../components/Nemo';
import { Button, Card, Chip, Input, Press, ScreenHeader, Sheet, T, toast } from '../../components/ui';
import { api, API_URL } from '../../lib/api';
import { dataChanged, useAuth } from '../../lib/auth';
import { haptic } from '../../lib/haptics';
import { NotifPrefs, syncSchedules, testNotification } from '../../lib/notifications';
import { colors, inr, parseAmount } from '../../lib/theme';

function Row({ icon, title, sub, onPress, right, danger }: { icon: string; title: string; sub?: string; onPress?: () => void; right?: React.ReactNode; danger?: boolean }) {
  return (
    <Press onPress={onPress} disabled={!onPress && !right} haptics="select" scaleTo={0.98} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13 }}>
      <View style={{ width: 38, height: 38, borderRadius: 13, backgroundColor: danger ? colors.coralSoft : colors.cardAlt, alignItems: 'center', justifyContent: 'center' }}><T size={18}>{icon}</T></View>
      <View style={{ flex: 1 }}>
        <T weight="bold" color={danger ? colors.danger : colors.text}>{title}</T>
        {sub ? <T size={12} color={colors.sub}>{sub}</T> : null}
      </View>
      {right ?? (onPress ? <T weight="bold" color={colors.faint}>›</T> : null)}
    </Press>
  );
}

export default function Settings() {
  const { user, logout } = useAuth();
  const [prefs, setPrefs] = useState<NotifPrefs | null>(null);
  const [sheet, setSheet] = useState<'finance' | 'privacy' | 'profile' | null>(null);
  useEffect(() => { api<{ prefs: NotifPrefs }>('/notifications/prefs').then(r => setPrefs(r.prefs)).catch(() => {}); }, []);
  const update = async (patch: Partial<NotifPrefs>) => {
    if (!prefs) return;
    const next = { ...prefs, ...patch }; setPrefs(next); haptic.select();
    try { await api('/notifications/prefs', { method: 'PUT', body: patch }); await syncSchedules(next); }
    catch (e: any) { toast(e.message, 'error'); setPrefs(prefs); }
  };
  const p = user?.profile || {};
  const toggle = (k: keyof NotifPrefs) => <Switch value={!!prefs?.[k]} onValueChange={v => update({ [k]: v } as any)} trackColor={{ true: colors.mint, false: colors.line }} thumbColor="#fff" />;

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 150, gap: 16 }}>
        <ScreenHeader title="Settings" />
        <Animated.View entering={FadeInDown.springify()}>
          <Card onPress={() => setSheet('profile')} style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <Nemo size={70} mood="wave" sparkles={false} />
            <View style={{ flex: 1 }}>
              <T size={20} weight="extrabold">{p.name || user?.name}</T>
              <T size={13} color={colors.sub}>{user?.email}</T>
              <T size={12} color={colors.sub}>{[p.occupation, p.city].filter(Boolean).join(' · ') || 'Tap to edit profile'}</T>
            </View>
            <T weight="bold" color={colors.faint}>›</T>
          </Card>
        </Animated.View>

        <Card style={{ paddingVertical: 6 }}>
          <Row icon="💼" title="Financial info" sub={p.incomeMonthly ? `Income ${inr(p.incomeMonthly)}/mo · Savings ${inr(p.savings || 0)}` : 'Add your income and savings'} onPress={() => setSheet('finance')} />
          <Row icon="📄" title="Import bank statement" sub="PDF or CSV" onPress={() => router.push('/statement')} />
          <Row icon="🧭" title="Redo onboarding" sub="Answer Nemo's questions again" onPress={() => router.push('/onboarding')} />
        </Card>

        <T size={13} weight="extrabold" color={colors.sub}>NOTIFICATIONS</T>
        <Card style={{ paddingVertical: 6 }}>
          <Row icon="⚠️" title="Spending limit alerts" sub="When a budget passes 80%" right={toggle('budgetAlerts')} />
          <Row icon="📝" title="Daily log reminder" sub={`Every day at ${prefs?.reminderTime || '20:00'}`} right={toggle('dailyReminder')} />
          {prefs?.dailyReminder && <View style={{ flexDirection: 'row', gap: 8, paddingBottom: 10, paddingLeft: 50, flexWrap: 'wrap' }}>{['09:00', '13:00', '20:00', '21:30'].map(t => <Chip key={t} label={t} active={prefs.reminderTime === t} onPress={() => update({ reminderTime: t })} />)}</View>}
          <Row icon="🪙" title="Weekly savings nudge" sub="Sundays at 10:00" right={toggle('savingsReminder')} />
          <Row icon="📊" title="Monthly summary" sub="1st of every month" right={toggle('monthlySummary')} />
          <Row icon="🔔" title="Send a test notification" sub={Platform.OS === 'web' ? 'Available on the phone app' : 'Tap it to jump to Budgets'} onPress={testNotification} />
        </Card>

        <T size={13} weight="extrabold" color={colors.sub}>CHATS & PRIVACY</T>
        <Card style={{ paddingVertical: 6 }}>
          <Row icon="🕘" title="Conversation history" sub="Continue, start new or delete" onPress={() => router.push('/chat?history=1')} />
          <Row icon="🔒" title="Privacy & data" sub="What Nemo stores, delete data" onPress={() => setSheet('privacy')} />
          <Row icon="👋" title="Log out" danger onPress={async () => { haptic.medium(); await logout(); router.replace('/auth?mode=login'); }} />
        </Card>
        <T size={11} color={colors.faint} center>Nemo v1.0 · Server {API_URL.replace(/^https?:\/\//, '')}</T>
      </ScrollView>
      <FinanceSheet visible={sheet === 'finance' || sheet === 'profile'} mode={sheet === 'profile' ? 'profile' : 'finance'} onClose={() => setSheet(null)} />
      <PrivacySheet visible={sheet === 'privacy'} onClose={() => setSheet(null)} />
    </SafeAreaView>
  );
}

function FinanceSheet({ visible, onClose, mode }: { visible: boolean; onClose: () => void; mode: 'finance' | 'profile' }) {
  const { user, saveProfile } = useAuth();
  const [f, setF] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!visible) return;
    const p = user?.profile || {};
    setF({ name: p.name || '', age: p.age ? String(p.age) : '', city: p.city || '', occupation: p.occupation || '', incomeMonthly: p.incomeMonthly ? String(p.incomeMonthly) : '', savings: p.savings ? String(p.savings) : '', debt: p.debt ? String(p.debt) : '' });
  }, [visible]);
  const save = async () => {
    setBusy(true);
    try {
      const data: Record<string, any> = mode === 'profile' ? { name: f.name.trim(), age: f.age ? Number(f.age) : null, city: f.city.trim(), occupation: f.occupation.trim() }
        : { incomeMonthly: parseAmount(f.incomeMonthly) || 0, savings: parseAmount(f.savings) || 0, debt: parseAmount(f.debt) || 0 };
      if (mode === 'profile' && !data.name) { toast('Name can\'t be empty', 'error'); setBusy(false); return; }
      await saveProfile(data); haptic.success(); toast('Saved'); dataChanged(); onClose();
    } catch (e: any) { toast(e.message, 'error'); } finally { setBusy(false); }
  };
  const num = Platform.OS === 'web' ? 'default' : 'numeric';
  return (
    <Sheet visible={visible} onClose={onClose} title={mode === 'profile' ? 'Profile' : 'Financial info'}>
      <View style={{ gap: 12 }}>
        {mode === 'profile' ? (<>
          <Input label="Name" value={f.name} onChangeText={v => setF({ ...f, name: v })} />
          <Input label="Age" value={f.age} onChangeText={v => setF({ ...f, age: v })} keyboardType={num} />
          <Input label="City" value={f.city} onChangeText={v => setF({ ...f, city: v })} />
          <Input label="Occupation" value={f.occupation} onChangeText={v => setF({ ...f, occupation: v })} />
        </>) : (<>
          <Input label="Monthly income (after tax)" prefix="₹" value={f.incomeMonthly} onChangeText={v => setF({ ...f, incomeMonthly: v })} keyboardType={num} />
          <Input label="Current savings" prefix="₹" value={f.savings} onChangeText={v => setF({ ...f, savings: v })} keyboardType={num} />
          <Input label="Total debt" prefix="₹" value={f.debt} onChangeText={v => setF({ ...f, debt: v })} keyboardType={num} />
          <T size={12} color={colors.sub}>Nemo uses these as estimates until real transactions come in, and labels them clearly.</T>
        </>)}
        <Button title="Save" onPress={save} loading={busy} />
      </View>
    </Sheet>
  );
}

function PrivacySheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { logout } = useAuth();
  const [confirm, setConfirm] = useState<'chats' | 'account' | null>(null);
  useEffect(() => { if (visible) setConfirm(null); }, [visible]);
  const delChats = async () => {
    if (confirm !== 'chats') { setConfirm('chats'); haptic.warning(); return; }
    try { await api('/conversations', { method: 'DELETE' }); toast('All conversations deleted'); setConfirm(null); } catch (e: any) { toast(e.message, 'error'); }
  };
  const delAccount = async () => {
    if (confirm !== 'account') { setConfirm('account'); haptic.warning(); return; }
    try { await api('/auth/me', { method: 'DELETE' }); await logout(); onClose(); router.replace('/intro'); } catch (e: any) { toast(e.message, 'error'); }
  };
  return (
    <Sheet visible={visible} onClose={onClose} title="Privacy & data">
      <View style={{ gap: 12 }}>
        {['Your data lives only on your Nemo server, protected by your login.', 'Passwords are hashed with bcrypt; your session token is stored in the phone\'s secure storage.', 'When AI answers are on, only a summary of your finances is sent to Google Gemini to answer your question. It is never used to sell you anything.', 'Statements are read in memory and never stored as files.'].map(t => (
          <View key={t} style={{ flexDirection: 'row', gap: 8 }}><T color={colors.mintDeep} weight="bold">✓</T><T size={14} color={colors.sub} style={{ flex: 1, lineHeight: 20 }}>{t}</T></View>
        ))}
        <Button title={confirm === 'chats' ? 'Tap again to delete all chats' : 'Delete all conversations'} variant="danger" onPress={delChats} />
        <Button title={confirm === 'account' ? 'Tap again — this deletes everything' : 'Delete my account'} variant="danger" onPress={delAccount} />
      </View>
    </Sheet>
  );
}
