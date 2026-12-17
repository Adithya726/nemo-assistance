import React, { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import { api, Budget, Tx } from '../lib/api';
import { dataChanged } from '../lib/auth';
import { haptic } from '../lib/haptics';
import { handleBudgetAlerts } from '../lib/notifications';
import { catMeta, colors, dateLabel, EXPENSE_CATEGORIES, INCOME_CATEGORIES, inr, parseAmount, today } from '../lib/theme';
import { Button, Card, CatIcon, Chip, Input, ProgressBar, Segmented, Sheet, T, toast } from './ui';

export function TxRow({ t, onPress }: { t: Tx; onPress?: () => void }) {
  return (
    <Card onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, marginBottom: 10 }}>
      <CatIcon category={t.category} />
      <View style={{ flex: 1 }}>
        <T weight="bold" numberOfLines={1}>{t.description || t.category}</T>
        <T size={12} color={colors.sub}>{t.category} · {dateLabel(t.date)}{t.source === 'statement' ? ' · 📄' : ''}</T>
      </View>
      <T weight="extrabold" size={16} color={t.type === 'income' ? colors.mintDeep : colors.text}>{t.type === 'income' ? '+' : '−'}{inr(t.amount)}</T>
    </Card>
  );
}

/** Add / edit / delete sheet for a transaction. Pass `tx` to edit. */
export function TxEditor({ visible, onClose, tx, defaultType = 'expense' }: { visible: boolean; onClose: () => void; tx?: Tx | null; defaultType?: 'income' | 'expense' }) {
  const [type, setType] = useState<'income' | 'expense'>(defaultType);
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(today());
  const [err, setErr] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<'save' | 'delete' | null>(null);
  const [confirmDel, setConfirmDel] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setType(tx?.type || defaultType); setAmount(tx ? String(tx.amount) : ''); setCategory(tx?.category || '');
    setDescription(tx?.description || ''); setDate(tx?.date || today()); setErr({}); setConfirmDel(false);
  }, [visible, tx]);

  const cats = type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  const save = async () => {
    const n = parseAmount(amount);
    const e: Record<string, string> = {};
    if (!n || n <= 0) e.amount = 'Enter an amount above ₹0';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || isNaN(Date.parse(date))) e.date = 'Use YYYY-MM-DD';
    else if (date > today()) e.date = "That's in the future";
    setErr(e);
    if (Object.keys(e).length) { haptic.error(); return; }
    setBusy('save');
    try {
      const body = { type, amount: n, category: category || undefined, description: description.trim(), date };
      const r = await api<{ alerts: any[] }>(tx ? `/transactions/${tx.id}` : '/transactions', { method: tx ? 'PUT' : 'POST', body });
      haptic.success(); toast(tx ? 'Updated!' : type === 'income' ? 'Income added 💰' : 'Expense logged ✓');
      dataChanged(); onClose(); handleBudgetAlerts(r.alerts);
    } catch (e: any) { toast(e.message, 'error'); }
    finally { setBusy(null); }
  };
  const del = async () => {
    if (!tx) return;
    if (!confirmDel) { setConfirmDel(true); haptic.warning(); return; }
    setBusy('delete');
    try { await api(`/transactions/${tx.id}`, { method: 'DELETE' }); haptic.success(); toast('Deleted'); dataChanged(); onClose(); }
    catch (e: any) { toast(e.message, 'error'); }
    finally { setBusy(null); }
  };
  const quickDates = [{ l: 'Today', v: today() }, { l: 'Yesterday', v: (() => { const d = new Date(); d.setDate(d.getDate() - 1); return d.toISOString().slice(0, 10); })() }];
  return (
    <Sheet visible={visible} onClose={onClose} title={tx ? 'Edit transaction' : 'Add transaction'}>
      <View style={{ gap: 14 }}>
        <Segmented options={[{ key: 'expense', label: '💸 Expense' }, { key: 'income', label: '💰 Income' }]} value={type} onChange={k => { setType(k); setCategory(''); }} />
        <Input label="Amount" prefix="₹" placeholder="0" value={amount} onChangeText={setAmount} keyboardType={Platform.OS === 'web' ? 'default' : 'numeric'} error={err.amount} autoFocus={!tx} style={{ minHeight: 62 }} />
        <Input label="What was it for?" placeholder={type === 'expense' ? 'e.g. Swiggy dinner' : 'e.g. Salary'} value={description} onChangeText={setDescription} />
        <T size={13} weight="semibold" color={colors.sub}>Category {category ? '' : '· auto-detected if left empty'}</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{cats.map(c => <Chip key={c} label={c} active={category === c} onPress={() => setCategory(category === c ? '' : c)} />)}</View>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
          <View style={{ flex: 1 }}><Input label="Date" value={date} onChangeText={setDate} placeholder="YYYY-MM-DD" error={err.date} /></View>
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>{quickDates.map(q => <Chip key={q.l} label={q.l} active={date === q.v} onPress={() => setDate(q.v)} />)}</View>
        <Button title={tx ? 'Save changes' : 'Add'} onPress={save} loading={busy === 'save'} />
        {tx && <Button title={confirmDel ? 'Tap again to delete' : 'Delete'} variant="danger" onPress={del} loading={busy === 'delete'} />}
      </View>
    </Sheet>
  );
}

export function BudgetLine({ b }: { b: Budget }) {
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

