import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { BudgetAlert } from './api';
import { kv } from './storage';
import { inr, monthKey } from './theme';
import { toast } from '../components/ui';

export type NotifPrefs = { budgetAlerts: boolean; dailyReminder: boolean; reminderTime: string; savingsReminder: boolean; monthlySummary: boolean };
const supported = Platform.OS !== 'web';

if (supported) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
}

export async function ensurePermission(): Promise<boolean> {
  if (!supported) return false;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', { name: 'Nemo', importance: Notifications.AndroidImportance.HIGH, lightColor: '#4FE0C1' });
  }
  const cur = await Notifications.getPermissionsAsync();
  if (cur.granted) return true;
  const req = await Notifications.requestPermissionsAsync();
  return req.granted;
}

/** Re-creates all scheduled local reminders from the user's preferences. */
export async function syncSchedules(prefs: NotifPrefs) {
  if (!supported) return;
  if (!(await ensurePermission())) return;
  await Notifications.cancelAllScheduledNotificationsAsync();
  const T = Notifications.SchedulableTriggerInputTypes;
  if (prefs.dailyReminder) {
    const [hour, minute] = prefs.reminderTime.split(':').map(Number);
    await Notifications.scheduleNotificationAsync({
      content: { title: 'Nemo here 👋', body: "Spent anything today? Log it in 5 seconds so your budget stays honest.", data: { url: '/money' } },
      trigger: { type: T.DAILY, hour, minute },
    });
  }
  if (prefs.savingsReminder) {
    await Notifications.scheduleNotificationAsync({
      content: { title: 'Savings check-in 🪙', body: 'A small top-up to your goals this week keeps the streak alive.', data: { url: '/goals' } },
      trigger: { type: T.WEEKLY, weekday: 1, hour: 10, minute: 0 },
    });
  }
  if (prefs.monthlySummary) {
    await Notifications.scheduleNotificationAsync({
      content: { title: 'Your monthly money story is ready 📊', body: 'See where last month went and how much you saved.', data: { url: '/home' } },
      trigger: { type: T.MONTHLY, day: 1, hour: 9, minute: 0 },
    });
  }
}

export async function testNotification() {
  if (!supported) { toast('Notifications work on the phone app — open Nemo on Android or iOS.', 'info'); return; }
  if (!(await ensurePermission())) { toast('Notifications are off. Turn them on in your phone settings.', 'warn'); return; }
  await Notifications.scheduleNotificationAsync({
    content: { title: 'Nemo test 🎉', body: 'Notifications are working! Tap me to open your budgets.', data: { url: '/goals?tab=budgets' } },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 2 },
  });
}

/** Fires the spending-limit alert once per budget, per month, per threshold (80% and 100%). */
export async function handleBudgetAlerts(alerts: BudgetAlert[] | undefined, enabled = true) {
  if (!alerts?.length || !enabled) return;
  const sent = await kv.get<Record<string, boolean>>('nemo_alerts_sent', {});
  for (const a of alerts) {
    const level = a.percent >= 100 ? 100 : 80;
    const key = `${monthKey()}:${a.category}:${level}`;
    if (sent[key]) continue;
    sent[key] = true;
    const name = a.category === 'overall' ? 'monthly' : a.category;
    const body = level === 100 ? `You've crossed your ${name} budget: ${inr(a.spent)} of ${inr(a.amount)}.` : `Heads up! ${a.percent}% of your ${name} budget is used (${inr(a.spent)} of ${inr(a.amount)}).`;
    toast(body, 'warn');
    if (supported && (await Notifications.getPermissionsAsync()).granted) {
      await Notifications.scheduleNotificationAsync({ content: { title: level === 100 ? 'Budget crossed 😬' : 'Budget at 80% ⚠️', body, data: { url: '/goals?tab=budgets' } }, trigger: null });
    }
  }
  await kv.set('nemo_alerts_sent', sent);
}

/** Deep-links a tapped notification to the screen in its data.url. */
export function useNotificationDeepLinks(enabled: boolean) {
  useEffect(() => {
    if (!supported || !enabled) return;
    const go = (r: Notifications.NotificationResponse | null) => {
      const url = r?.notification.request.content.data?.url;
      if (typeof url === 'string') setTimeout(() => router.push(url as any), 50);
    };
    Notifications.getLastNotificationResponseAsync().then(go).catch(() => {});
    const sub = Notifications.addNotificationResponseReceivedListener(go);
    return () => sub.remove();
  }, [enabled]);
}
