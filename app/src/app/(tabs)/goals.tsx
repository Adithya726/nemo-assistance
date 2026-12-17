import React, { useEffect, useState } from 'react';
import { Modal, Platform, RefreshControl, ScrollView, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import Animated, { FadeIn, FadeInDown, ZoomIn } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Nemo } from '../../components/Nemo';
import { Button, Card, Chip, EmptyState, ErrorState, Input, Press, Ring, ScreenHeader, Segmented, Sheet, Skeleton, T, toast } from '../../components/ui';
import { api, Budget, Goal } from '../../lib/api';
import { dataChanged } from '../../lib/auth';
import { haptic } from '../../lib/haptics';
import { useApi } from '../../lib/useApi';
import { colors, EXPENSE_CATEGORIES, inr, parseAmount } from '../../lib/theme';
import { BudgetLine } from '../../components/Tx';

const EMOJIS = ['🎯', '🛟', '🏖️', '💻', '📱', '🏠', '🚗', '🎓', '💍', '🎁', '📈', '✈️'];

export default function Goals() {
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<'goals' | 'budgets'>(params.tab === 'budgets' ? 'budgets' : 'goals');
  useEffect(() => { if (params.tab === 'budgets' || params.tab === 'goals') setTab(params.tab); }, [params.tab]);
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ paddingHorizontal: 20, gap: 10, paddingBottom: 6 }}>
        <ScreenHeader title={tab === 'goals' ? 'Goals' : 'Budgets'} subtitle={tab === 'goals' ? 'Save for what matters' : 'Spend with a plan'} />
        <Segmented options={[{ key: 'goals', label: '🎯 Goals' }, { key: 'budgets', label: '🧾 Budgets' }]} value={tab} onChange={setTab} />
      </View>
      {tab === 'goals' ? <GoalsList /> : <BudgetsList />}
    </SafeAreaView>
  );
}

function GoalsList() {
  const { data, error, loading, refreshing, reload } = useApi<{ goals: Goal[] }>('/goals');
  const [editing, setEditing] = useState<Goal | null>(null);
  const [adding, setAdding] = useState(false);
  const [celebrate, setCelebrate] = useState<Goal | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const addMoney = async (g: Goal, amt: number) => {
    setBusy(g.id);
    try {
      const r = await api<{ goal: Goal; reached: boolean }>(`/goals/${g.id}`, { method: 'PUT', body: { add: amt } });
      dataChanged();
      if (r.reached) { setCelebrate(r.goal); haptic.success(); } else { haptic.tap(); toast(`${inr(amt)} added to ${g.name} 🪙`); }
    } catch (e: any) { toast(e.message, 'error'); } finally { setBusy(null); }
  };
  const goals = data?.goals || [];
  const total = goals.reduce((s, g) => s + g.saved, 0);
  return (
    <>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 150, gap: 14 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={reload} tintColor={colors.mintDeep} />}>
        {loading && !data ? [0, 1, 2].map(i => <Skeleton key={i} h={150} r={24} />)
          : error && !data ? <ErrorState message={error} onRetry={reload} />
            : !goals.length ? <EmptyState mood="happy" title="No goals yet" body="A trip, a new phone, an emergency fund — tell me what you're saving for and I'll help you get there." action="Create a goal" onAction={() => setAdding(true)} />
              : (<>
                <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.goldSoft }}>
                  <Nemo size={70} jar mood="happy" sparkles={false} />
                  <View style={{ flex: 1 }}><T size={12} weight="bold" color={colors.sub}>TOTAL SAVED IN GOALS</T><T size={26} weight="extrabold">{inr(total)}</T></View>
                </Card>
                {goals.map((g, i) => {
                  const done = g.saved >= g.target;
                  const months = g.deadline ? Math.max(1, Math.ceil((new Date(g.deadline).getTime() - Date.now()) / (30.4 * 864e5))) : null;
                  return (
                    <Animated.View key={g.id} entering={FadeInDown.delay(i * 70).springify()}>
                      <Card style={{ gap: 14 }}>
                        <Press onPress={() => setEditing(g)} haptics="select" style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                          <Ring value={g.percent} size={78} color={done ? colors.gold : colors.mintDeep}><T size={26}>{g.emoji}</T></Ring>
                          <View style={{ flex: 1, gap: 2 }}>
                            <T size={17} weight="extrabold">{g.name}</T>
                            <T size={14} weight="semibold">{inr(g.saved)} <T size={14} color={colors.sub}>of {inr(g.target)}</T></T>
                            <T size={12} color={done ? colors.mintDeep : colors.sub} weight="semibold">{done ? 'Goal reached! 🎉' : months ? `${inr((g.target - g.saved) / months)}/month · ${months} months left` : `${Math.round(g.percent * 100)}% there`}</T>
                          </View>
                          <T weight="bold" color={colors.faint}>›</T>
                        </Press>
                        {!done && <View style={{ flexDirection: 'row', gap: 8 }}>{[500, 1000, 5000].map(a => <Chip key={a} label={`+${inr(a)}`} onPress={() => busy !== g.id && addMoney(g, a)} />)}</View>}
                      </Card>
                    </Animated.View>
                  );
                })}
                <Button title="New goal" icon="+" variant="secondary" onPress={() => setAdding(true)} />
              </>)}
      </ScrollView>
      <GoalEditor visible={adding || !!editing} goal={editing} onClose={() => { setAdding(false); setEditing(null); }} />
      <Modal visible={!!celebrate} transparent animationType="fade" onRequestClose={() => setCelebrate(null)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(27,35,64,0.55)', alignItems: 'center', justifyContent: 'center', padding: 30 }}>
          <Animated.View entering={ZoomIn.springify().damping(12)} style={{ backgroundColor: colors.bg, borderRadius: 32, padding: 26, alignItems: 'center', gap: 8, width: '100%', maxWidth: 360 }}>
            <Nemo mood="celebrate" size={170} jar />
            <T size={26} weight="extrabold" center>Goal reached! {celebrate?.emoji}</T>
            <T color={colors.sub} center>You saved {inr(celebrate?.target)} for {celebrate?.name}. I'm so proud of you!</T>
            <Button title="Woohoo!" onPress={() => setCelebrate(null)} style={{ alignSelf: 'stretch', marginTop: 10 }} />
          </Animated.View>
        </View>
      </Modal>
    </>
  );
}

function GoalEditor({ visible, onClose, goal }: { visible: boolean; onClose: () => void; goal: Goal | null }) {
  const [f, setF] = useState({ name: '', target: '', saved: '', deadline: '', emoji: '🎯' });
  const [err, setErr] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  useEffect(() => { if (visible) { setF({ name: goal?.name || '', target: goal ? String(goal.target) : '', saved: goal ? String(goal.saved) : '', deadline: goal?.deadline || '', emoji: goal?.emoji || '🎯' }); setErr({}); setConfirmDel(false); } }, [visible, goal]);
  const save = async () => {
    const e: Record<string, string> = {};
    const target = parseAmount(f.target), saved = f.saved ? parseAmount(f.saved) : 0;
    if (!f.name.trim()) e.name = 'Name your goal';
    if (!target) e.target = 'Enter a target amount';
    if (saved === null) e.saved = 'Enter a valid amount';
    if (f.deadline && (!/^\d{4}-\d{2}-\d{2}$/.test(f.deadline) || isNaN(Date.parse(f.deadline)))) e.deadline = 'Use YYYY-MM-DD';
    setErr(e); if (Object.keys(e).length) { haptic.error(); return; }
    setBusy(true);
    try {
      const body = { name: f.name.trim(), target, saved, deadline: f.deadline || null, emoji: f.emoji };
      await api(goal ? `/goals/${goal.id}` : '/goals', { method: goal ? 'PUT' : 'POST', body });
      haptic.success(); toast(goal ? 'Goal updated' : 'Goal created! Let\'s do this 💪'); dataChanged(); onClose();
    } catch (er: any) { toast(er.message, 'error'); } finally { setBusy(false); }
  };
  const del = async () => {
    if (!confirmDel) { setConfirmDel(true); haptic.warning(); return; }
    try { await api(`/goals/${goal!.id}`, { method: 'DELETE' }); toast('Goal deleted'); dataChanged(); onClose(); } catch (er: any) { toast(er.message, 'error'); }
  };
  const num = Platform.OS === 'web' ? 'default' : 'numeric';
  return (
    <Sheet visible={visible} onClose={onClose} title={goal ? 'Edit goal' : 'New goal'}>
      <View style={{ gap: 14 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{EMOJIS.map(e => <Press key={e} onPress={() => setF({ ...f, emoji: e })} haptics="select" style={{ width: 46, height: 46, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: f.emoji === e ? colors.mintSoft : '#fff', borderWidth: 1.5, borderColor: f.emoji === e ? colors.mint : colors.line }}><T size={22}>{e}</T></Press>)}</View>
        <Input label="Goal name" placeholder="e.g. Goa trip" value={f.name} onChangeText={v => setF({ ...f, name: v })} error={err.name} />
        <Input label="Target" prefix="₹" placeholder="40000" value={f.target} onChangeText={v => setF({ ...f, target: v })} keyboardType={num} error={err.target} />
        <Input label="Already saved" prefix="₹" placeholder="0" value={f.saved} onChangeText={v => setF({ ...f, saved: v })} keyboardType={num} error={err.saved} />
        <Input label="Target date (optional)" placeholder="YYYY-MM-DD" value={f.deadline} onChangeText={v => setF({ ...f, deadline: v })} error={err.deadline} />
        <Button title={goal ? 'Save' : 'Create goal'} onPress={save} loading={busy} />
        {goal && <Button title={confirmDel ? 'Tap again to delete' : 'Delete goal'} variant="danger" onPress={del} />}
      </View>
    </Sheet>
  );
}

function BudgetsList() {
  const { data, error, loading, refreshing, reload } = useApi<{ budgets: Budget[] }>('/budgets');
  const [editing, setEditing] = useState<Budget | null>(null);
  const [adding, setAdding] = useState(false);
  const budgets = data?.budgets || [];
  return (
    <>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 150, gap: 12 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={reload} tintColor={colors.mintDeep} />}>
        {loading && !data ? [0, 1, 2].map(i => <Skeleton key={i} h={80} r={24} />)
          : error && !data ? <ErrorState message={error} onRetry={reload} />
            : !budgets.length ? <EmptyState mood="thinking" title="No budgets yet" body="Set a monthly limit and I'll nudge you when you hit 80% — before it's too late." action="Set a budget" onAction={() => setAdding(true)} />
              : (<>
                {budgets.map((b, i) => (
                  <Animated.View key={b.id} entering={FadeInDown.delay(i * 60)}>
                    <Card onPress={() => setEditing(b)}><BudgetLine b={b} /></Card>
                  </Animated.View>
                ))}
                <Button title="Add budget" icon="+" variant="secondary" onPress={() => setAdding(true)} />
              </>)}
      </ScrollView>
      <BudgetEditor visible={adding || !!editing} budget={editing} existing={budgets.map(b => b.category)} onClose={() => { setAdding(false); setEditing(null); }} />
    </>
  );
}

function BudgetEditor({ visible, onClose, budget, existing }: { visible: boolean; onClose: () => void; budget: Budget | null; existing: string[] }) {
  const [category, setCategory] = useState('overall');
  const [amount, setAmount] = useState('');
  const [err, setErr] = useState('');
  const [confirmDel, setConfirmDel] = useState(false);
  useEffect(() => { if (visible) { setCategory(budget?.category || (existing.includes('overall') ? 'Food' : 'overall')); setAmount(budget ? String(budget.amount) : ''); setErr(''); setConfirmDel(false); } }, [visible, budget]);
  const save = async () => {
    const n = parseAmount(amount);
    if (!n) { setErr('Enter a monthly limit'); haptic.error(); return; }
    try { await api('/budgets', { method: 'PUT', body: { category, amount: n } }); haptic.success(); toast('Budget saved'); dataChanged(); onClose(); } catch (e: any) { toast(e.message, 'error'); }
  };
  const del = async () => {
    if (!confirmDel) { setConfirmDel(true); haptic.warning(); return; }
    try { await api(`/budgets/${budget!.id}`, { method: 'DELETE' }); toast('Budget removed'); dataChanged(); onClose(); } catch (e: any) { toast(e.message, 'error'); }
  };
  return (
    <Sheet visible={visible} onClose={onClose} title={budget ? 'Edit budget' : 'New budget'}>
      <View style={{ gap: 14 }}>
        {!budget && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{['overall', ...EXPENSE_CATEGORIES].map(c => <Chip key={c} label={c === 'overall' ? 'Monthly total' : c} active={category === c} onPress={() => setCategory(c)} />)}</View>}
        <Input label={`Monthly limit${budget ? ` · ${budget.category === 'overall' ? 'Monthly total' : budget.category}` : ''}`} prefix="₹" placeholder="5000" value={amount} onChangeText={setAmount} keyboardType={Platform.OS === 'web' ? 'default' : 'numeric'} error={err} autoFocus />
        <Button title="Save budget" onPress={save} />
        {budget && <Button title={confirmDel ? 'Tap again to remove' : 'Remove budget'} variant="danger" onPress={del} />}
      </View>
    </Sheet>
  );
}
