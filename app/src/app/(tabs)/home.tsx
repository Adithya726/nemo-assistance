import React, { useState } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import Animated, { FadeInDown, FadeInRight } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GazeArea, Nemo } from '../../components/Nemo';
import { Card, Donut, EmptyState, ErrorState, GradientCard, Press, ProgressBar, Ring, SectionTitle, Skeleton, T, Tag } from '../../components/ui';
import { TxEditor, TxRow } from '../../components/Tx';
import { Insight, Summary, Tx } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useApi } from '../../lib/useApi';
import { catMeta, colors, greeting, inr, monthLabel, shadow } from '../../lib/theme';

export default function Home() {
  const { user } = useAuth();
  const { data, error, loading, refreshing, reload } = useApi<{ summary: Summary; insights: Insight[] }>('/dashboard');
  const [editing, setEditing] = useState<Tx | null>(null);
  const [adding, setAdding] = useState(false);
  const s = data?.summary;
  const name = user?.profile?.name || user?.name || 'there';

  return (
    <GazeArea>
      <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.bg }}>
        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 140 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={reload} tintColor={colors.mintDeep} />} showsVerticalScrollIndicator={false}>
          <Animated.View entering={FadeInDown.springify()} style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 18 }}>
            <View style={{ flex: 1 }}>
              <T size={14} color={colors.sub} weight="semibold">{greeting()},</T>
              <T size={28} weight="extrabold">{name} 👋</T>
            </View>
            <Press onPress={() => setAdding(true)} accessibilityLabel="Add transaction" style={[{ width: 48, height: 48, borderRadius: 24, backgroundColor: colors.navy, alignItems: 'center', justifyContent: 'center' }, shadow(2)]}><T size={24} color="#fff" weight="bold">+</T></Press>
          </Animated.View>

          {loading && !data ? <HomeSkeleton /> : error && !data ? <ErrorState message={error} onRetry={reload} /> : s ? (
            <>
              <Hero s={s} />
              <Insights items={data!.insights} />

              {!s.hasTransactions && !s.profileComplete ? (
                <EmptyState mood="wave" title="Your dashboard is waiting" body="Add your first expense or import a bank statement, and I'll draw your money map." action="Import a statement" onAction={() => router.push('/statement')} />
              ) : (<>
                <SectionTitle title="Where it went" action="Details" onAction={() => router.push('/money')} />
                <Breakdown s={s} />
                <SectionTitle title="Income vs expenses" />
                <Trend s={s} />
                <SectionTitle title="Budgets" action={s.budgets.length ? 'Manage' : 'Set one'} onAction={() => router.push('/goals?tab=budgets')} />
                {s.budgets.length ? <Card style={{ gap: 16 }}>{s.budgets.slice(0, 4).map(b => <BudgetLine key={b.id} b={b} />)}</Card>
                  : <Card onPress={() => router.push('/goals?tab=budgets')} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}><Nemo size={54} mood="thinking" interactive={false} sparkles={false} /><T weight="semibold" style={{ flex: 1 }}>Set a monthly budget and I'll warn you at 80%.</T></Card>}
                <SectionTitle title="Savings goals" action="All goals" onAction={() => router.push('/goals')} />
                <Goals s={s} />
                <SectionTitle title="Recent" action="See all" onAction={() => router.push('/money')} />
                {s.recent.length ? s.recent.slice(0, 5).map((t, i) => <Animated.View key={t.id} entering={FadeInDown.delay(i * 50)}><TxRow t={t} onPress={() => setEditing(t)} /></Animated.View>)
                  : <Card><T color={colors.sub}>No transactions yet. Tap + to add one.</T></Card>}
              </>)}
            </>
          ) : null}
        </ScrollView>
        <FloatingNemo />
        <TxEditor visible={adding || !!editing} tx={editing} onClose={() => { setAdding(false); setEditing(null); }} />
      </SafeAreaView>
    </GazeArea>
  );
}

function Hero({ s }: { s: Summary }) {
  const over = s.left < 0;
  return (
    <Animated.View entering={FadeInDown.delay(80).springify()}>
      <GradientCard colors={over ? ['#FF8A7A', '#E5484D'] : ['#34D8B5', '#139C80']}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <View style={{ flex: 1 }}>
            <T size={13} weight="bold" color="rgba(255,255,255,0.85)">LEFT THIS MONTH</T>
            <T size={40} weight="extrabold" color="#fff" style={{ marginTop: 4 }}>{inr(s.left)}</T>
            {(s.incomeIsEstimate || s.expenseIsEstimate) && <View style={{ marginTop: 6 }}><Tag text="Includes estimates from onboarding" color="#7A5A00" bg="#FFF3D1" /></View>}
          </View>
          <Nemo size={84} mood={over ? 'worried' : (s.savingsRate ?? 0) > 0.3 ? 'celebrate' : 'happy'} jar sparkles={false} />
        </View>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 18 }}>
          {[{ l: 'Income', v: s.income, est: s.incomeIsEstimate, i: '↓' }, { l: 'Spent', v: s.expense, est: s.expenseIsEstimate, i: '↑' }].map(x => (
            <View key={x.l} style={{ flex: 1, backgroundColor: 'rgba(255,255,255,0.18)', borderRadius: 18, padding: 12 }}>
              <T size={12} weight="bold" color="rgba(255,255,255,0.85)">{x.i} {x.l}{x.est ? ' · est.' : ''}</T>
              <T size={18} weight="extrabold" color="#fff">{inr(x.v)}</T>
            </View>
          ))}
        </View>
        {s.daysLeft > 0 && s.dailyAllowance > 0 && <T size={13} weight="semibold" color="rgba(255,255,255,0.92)" style={{ marginTop: 12 }}>≈ {inr(s.dailyAllowance)}/day for the next {s.daysLeft} days</T>}
      </GradientCard>
    </Animated.View>
  );
}

function Insights({ items }: { items: Insight[] }) {
  if (!items?.length) return null;
  const bg: Record<string, string> = { worried: colors.coralSoft, celebrate: colors.goldSoft, thinking: '#EEF0FF', happy: colors.mintSoft, wave: colors.mintSoft };
  return (
    <>
      <SectionTitle title="Nemo noticed" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 12 }}>
        {items.map((it, i) => (
          <Animated.View key={it.id} entering={FadeInRight.delay(i * 90).springify()}>
            <Press onPress={() => it.action && router.push(it.action.route as any)} scaleTo={0.97} style={{ width: 270, minHeight: 150, backgroundColor: bg[it.mood] || colors.mintSoft, borderRadius: 24, padding: 16, gap: 6 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Nemo size={46} mood={it.mood} interactive={false} sparkles={false} />
                <T size={15} weight="extrabold" style={{ flex: 1 }} numberOfLines={2}>{it.title}</T>
              </View>
              <T size={13} color={colors.sub} style={{ lineHeight: 19 }}>{it.body}</T>
              {it.action && <T size={13} weight="extrabold" color={colors.mintDark} style={{ marginTop: 'auto' }}>{it.action.label} →</T>}
            </Press>
          </Animated.View>
        ))}
      </ScrollView>
    </>
  );
}

function Breakdown({ s }: { s: Summary }) {
  const cats = s.byCategory.slice(0, 6);
  const rest = s.byCategory.slice(6).reduce((a, c) => a + c.amount, 0);
  const data = [...cats.map(c => ({ value: c.amount, color: catMeta(c.category).color })), ...(rest ? [{ value: rest, color: '#D9CCBF' }] : [])];
  const total = s.byCategory.reduce((a, c) => a + c.amount, 0);
  if (!total) return <Card><T color={colors.sub}>No spending recorded this month yet.</T></Card>;
  return (
    <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
      <Donut data={data} size={140} stroke={20}>
        <T size={11} weight="bold" color={colors.sub}>{s.byCategory[0]?.estimated ? 'ESTIMATED' : 'SPENT'}</T>
        <T size={17} weight="extrabold">{inr(total, { compact: true })}</T>
      </Donut>
      <View style={{ flex: 1, gap: 8 }}>
        {cats.slice(0, 5).map(c => (
          <View key={c.category} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: catMeta(c.category).color }} />
            <T size={13} weight="semibold" style={{ flex: 1 }} numberOfLines={1}>{c.category}</T>
            <T size={13} weight="bold">{Math.round(c.share * 100)}%</T>
          </View>
        ))}
      </View>
    </Card>
  );
}

function Trend({ s }: { s: Summary }) {
  const max = Math.max(1, ...s.trend.flatMap(t => [t.income, t.expense]));
  return (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', height: 130 }}>
        {s.trend.map((t, i) => (
          <View key={t.month} style={{ alignItems: 'center', flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: 110 }}>
              <Animated.View entering={FadeInDown.delay(i * 60)} style={{ width: 11, height: Math.max(4, (t.income / max) * 110), borderRadius: 6, backgroundColor: colors.mint }} />
              <Animated.View entering={FadeInDown.delay(i * 60 + 30)} style={{ width: 11, height: Math.max(4, (t.expense / max) * 110), borderRadius: 6, backgroundColor: colors.coral }} />
            </View>
            <T size={11} weight={i === s.trend.length - 1 ? 'extrabold' : 'semibold'} color={i === s.trend.length - 1 ? colors.text : colors.sub} style={{ marginTop: 6 }}>{monthLabel(t.month)}</T>
          </View>
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: 16, marginTop: 12 }}>
        <T size={12} weight="semibold" color={colors.sub}><T size={12} color={colors.mint}>●</T> Income</T>
        <T size={12} weight="semibold" color={colors.sub}><T size={12} color={colors.coral}>●</T> Expenses</T>
      </View>
    </Card>
  );
}

export function BudgetLine({ b }: { b: Summary['budgets'][number] }) {
  const pct = b.percent;
  const color = pct >= 1 ? colors.danger : pct >= 0.8 ? colors.coral : pct >= 0.6 ? colors.gold : colors.mintDeep;
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <T weight="bold">{catMeta(b.category).icon} {b.category === 'overall' ? 'Monthly total' : b.category}</T>
        <T size={13} weight="semibold" color={pct >= 0.8 ? colors.coral : colors.sub}>{inr(b.spent)} / {inr(b.amount)}</T>
      </View>
      <ProgressBar value={pct} color={color} />
      {pct >= 0.8 && <T size={12} weight="bold" color={colors.coral}>{pct >= 1 ? `Over by ${inr(-b.remaining)}` : `${Math.round(pct * 100)}% used — ${inr(b.remaining)} left`}</T>}
    </View>
  );
}

function Goals({ s }: { s: Summary }) {
  if (!s.goals.length) return <Card onPress={() => router.push('/goals')} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}><Nemo size={54} jar interactive={false} sparkles={false} /><T weight="semibold" style={{ flex: 1 }}>Start a savings goal — a trip, a gadget, an emergency fund.</T></Card>;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 12 }}>
      {s.goals.map(g => (
        <Card key={g.id} onPress={() => router.push('/goals')} style={{ width: 150, alignItems: 'center', gap: 8 }}>
          <Ring value={g.percent} size={84} color={g.percent >= 1 ? colors.gold : colors.mintDeep}><T size={26}>{g.emoji}</T></Ring>
          <T weight="bold" numberOfLines={1}>{g.name}</T>
          <T size={12} color={colors.sub}>{inr(g.saved, { compact: true })} of {inr(g.target, { compact: true })}</T>
        </Card>
      ))}
    </ScrollView>
  );
}

function FloatingNemo() {
  return (
    <Animated.View entering={FadeInDown.delay(600).springify()} style={{ position: 'absolute', right: 18, bottom: 112 }}>
      <Press onPress={() => router.push('/chat')} accessibilityLabel="Ask Nemo" style={[{ flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 32, paddingLeft: 4, paddingRight: 16, borderWidth: 1, borderColor: colors.line }, shadow(3)]}>
        <Nemo size={56} mood="wave" interactive={false} sparkles={false} />
        <T weight="extrabold" size={14}>Ask Nemo</T>
      </Press>
    </Animated.View>
  );
}

function HomeSkeleton() {
  return (
    <View style={{ gap: 16 }}>
      <Skeleton h={200} r={28} />
      <View style={{ flexDirection: 'row', gap: 12 }}><Skeleton w={270} h={140} r={24} /><Skeleton w={120} h={140} r={24} /></View>
      <Skeleton h={170} r={24} />
      <Skeleton h={60} r={20} /><Skeleton h={60} r={20} />
    </View>
  );
}
