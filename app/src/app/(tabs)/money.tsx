import React, { useMemo, useState } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Card, Chip, EmptyState, ErrorState, IconButton, Press, ScreenHeader, Segmented, Skeleton, T } from '../../components/ui';
import { TxEditor, TxRow } from '../../components/Tx';
import { Tx } from '../../lib/api';
import { useApi } from '../../lib/useApi';
import { colors, dateLabel, EXPENSE_CATEGORIES, INCOME_CATEGORIES, inr, monthKey, shadow } from '../../lib/theme';

type Period = 'this' | 'last' | '3m' | 'all';
function periodQuery(p: Period) {
  const d = new Date();
  if (p === 'this') return `month=${monthKey(d)}`;
  if (p === 'last') { d.setMonth(d.getMonth() - 1, 1); return `month=${monthKey(d)}`; }
  if (p === '3m') { d.setMonth(d.getMonth() - 2, 1); return `from=${monthKey(d)}-01`; }
  return '';
}

export default function Money() {
  const [period, setPeriod] = useState<Period>('this');
  const [type, setType] = useState<'all' | 'expense' | 'income'>('all');
  const [category, setCategory] = useState<string | null>(null);
  const [editing, setEditing] = useState<Tx | null>(null);
  const [adding, setAdding] = useState(false);
  const qs = [periodQuery(period), type !== 'all' ? `type=${type}` : '', category ? `category=${encodeURIComponent(category)}` : ''].filter(Boolean).join('&');
  const { data, error, loading, refreshing, reload } = useApi<{ transactions: Tx[] }>(`/transactions${qs ? '?' + qs : ''}`);
  const txs = data?.transactions || [];
  const totals = useMemo(() => ({ in: txs.filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0), out: txs.filter(t => t.type === 'expense').reduce((s, t) => s + t.amount, 0) }), [txs]);
  const grouped = useMemo(() => { const g: { date: string; items: Tx[] }[] = []; for (const t of txs) { const last = g[g.length - 1]; if (last?.date === t.date) last.items.push(t); else g.push({ date: t.date, items: [t] }); } return g; }, [txs]);
  const cats = type === 'income' ? INCOME_CATEGORIES : type === 'expense' ? EXPENSE_CATEGORIES : [...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES];

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ paddingHorizontal: 20 }}>
        <ScreenHeader title="Money" subtitle="Every rupee in and out" right={<IconButton icon="📄" label="Import statement" onPress={() => router.push('/statement')} />} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 8, paddingBottom: 150 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={reload} tintColor={colors.mintDeep} />} stickyHeaderIndices={[]}>
        <Segmented options={[{ key: 'this', label: 'This month' }, { key: 'last', label: 'Last month' }, { key: '3m', label: '3 months' }, { key: 'all', label: 'All' }]} value={period} onChange={setPeriod} />
        <View style={{ flexDirection: 'row', gap: 12, marginTop: 14 }}>
          <Card style={{ flex: 1, padding: 14 }}><T size={12} weight="bold" color={colors.sub}>MONEY IN</T><T size={20} weight="extrabold" color={colors.mintDeep}>{inr(totals.in)}</T></Card>
          <Card style={{ flex: 1, padding: 14 }}><T size={12} weight="bold" color={colors.sub}>MONEY OUT</T><T size={20} weight="extrabold" color={colors.coral}>{inr(totals.out)}</T></Card>
        </View>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}>
          {(['all', 'expense', 'income'] as const).map(k => <Chip key={k} label={k === 'all' ? 'All' : k === 'expense' ? 'Expenses' : 'Income'} active={type === k} onPress={() => { setType(k); setCategory(null); }} />)}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20, marginTop: 10 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>
          {cats.map(c => <Chip key={c} label={c} active={category === c} color={colors.mintDeep} onPress={() => setCategory(category === c ? null : c)} />)}
        </ScrollView>

        <View style={{ marginTop: 16 }}>
          {loading && !data ? [0, 1, 2, 3, 4].map(i => <Skeleton key={i} h={68} r={20} style={{ marginBottom: 10 }} />)
            : error && !data ? <ErrorState message={error} onRetry={reload} />
              : !txs.length ? <EmptyState mood={category || type !== 'all' ? 'thinking' : 'sleepy'} title={category || type !== 'all' || period !== 'all' ? 'Nothing matches these filters' : 'No transactions yet'} body={category ? `No ${category} entries in this period.` : 'Add your first one, or import a bank statement to fill this up in seconds.'} action="Add transaction" onAction={() => setAdding(true)} />
                : grouped.map((g, gi) => (
                  <Animated.View key={g.date} entering={FadeInDown.delay(Math.min(gi, 8) * 40)}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: gi ? 10 : 0, marginBottom: 8 }}>
                      <T size={13} weight="extrabold" color={colors.sub}>{dateLabel(g.date).toUpperCase()}</T>
                      <T size={12} weight="semibold" color={colors.faint}>{inr(g.items.filter(t => t.type === 'expense').reduce((s, t) => s + t.amount, 0))} spent</T>
                    </View>
                    {g.items.map(t => <TxRow key={t.id} t={t} onPress={() => setEditing(t)} />)}
                  </Animated.View>
                ))}
        </View>
      </ScrollView>
      <View style={{ position: 'absolute', right: 20, bottom: 112 }}><Press onPress={() => setAdding(true)} haptics="medium" accessibilityLabel="Add transaction" style={[{ width: 60, height: 60, borderRadius: 30, backgroundColor: colors.mintDeep, alignItems: 'center', justifyContent: 'center' }, shadow(3)]}>
        <T size={30} color="#fff" weight="bold">+</T>
      </Press></View>
      <TxEditor visible={adding || !!editing} tx={editing} defaultType={type === 'income' ? 'income' : 'expense'} onClose={() => { setAdding(false); setEditing(null); }} />
    </SafeAreaView>
  );
}
