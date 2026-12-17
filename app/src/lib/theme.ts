import { Platform, ViewStyle } from 'react-native';

export const colors = {
  bg: '#FFF8F2',
  card: '#FFFFFF',
  cardAlt: '#FFF1E6',
  navy: '#1B2340',
  text: '#1B2340',
  sub: '#6B7390',
  faint: '#A3A9BF',
  line: '#F0E6DC',
  mint: '#4FE0C1',
  mintDeep: '#22B79A',
  mintDark: '#0E8C75',
  mintSoft: '#DDFBF3',
  coral: '#FF7A6B',
  coralSoft: '#FFE6E2',
  gold: '#FFC845',
  goldSoft: '#FFF3D1',
  pink: '#FF9EB5',
  sky: '#7CB8FF',
  lilac: '#B79CFF',
  danger: '#E5484D',
  white: '#FFFFFF',
};

export const radius = { sm: 12, md: 20, lg: 24, xl: 28, pill: 999 };

export const fonts = {
  regular: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  semibold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
  extrabold: 'PlusJakartaSans_800ExtraBold',
};

export const shadow = (level: 1 | 2 | 3 = 1): ViewStyle =>
  Platform.select({
    web: { boxShadow: `0 ${level * 4}px ${level * 14}px rgba(27,35,64,${0.05 + level * 0.02})` } as any,
    default: {
      shadowColor: '#1B2340', shadowOpacity: 0.06 + level * 0.025, shadowRadius: level * 8,
      shadowOffset: { width: 0, height: level * 4 }, elevation: level * 3,
    },
  }) as ViewStyle;

export const CATEGORY_META: Record<string, { color: string; icon: string }> = {
  Food: { color: '#FF7A6B', icon: '🍜' },
  Groceries: { color: '#7DD87D', icon: '🛒' },
  Transport: { color: '#7CB8FF', icon: '🚕' },
  Rent: { color: '#B79CFF', icon: '🏠' },
  Bills: { color: '#FFB36B', icon: '💡' },
  Shopping: { color: '#FF9EB5', icon: '🛍️' },
  Subscriptions: { color: '#6C7BFF', icon: '📺' },
  Entertainment: { color: '#FFC845', icon: '🎬' },
  Health: { color: '#4FE0C1', icon: '💊' },
  Education: { color: '#5AC8FA', icon: '📚' },
  EMI: { color: '#E5484D', icon: '🏦' },
  Investments: { color: '#22B79A', icon: '📈' },
  Transfers: { color: '#A3A9BF', icon: '🔁' },
  Other: { color: '#C9B8A8', icon: '✨' },
  Salary: { color: '#22B79A', icon: '💼' },
  Freelance: { color: '#4FE0C1', icon: '💻' },
  Business: { color: '#0E8C75', icon: '🏪' },
  Refund: { color: '#7CB8FF', icon: '↩️' },
  Interest: { color: '#FFC845', icon: '🪙' },
  Gift: { color: '#FF9EB5', icon: '🎁' },
  'Other Income': { color: '#7DD87D', icon: '💰' },
  overall: { color: '#22B79A', icon: '🧾' },
};
export const catMeta = (c: string) => CATEGORY_META[c] || CATEGORY_META.Other;

export const EXPENSE_CATEGORIES = ['Food', 'Groceries', 'Transport', 'Rent', 'Bills', 'Shopping', 'Subscriptions', 'Entertainment', 'Health', 'Education', 'EMI', 'Investments', 'Transfers', 'Other'];
export const INCOME_CATEGORIES = ['Salary', 'Freelance', 'Business', 'Refund', 'Interest', 'Gift', 'Other Income'];

export function inr(n: number | null | undefined, opts: { compact?: boolean; sign?: boolean } = {}) {
  if (n === null || n === undefined || isNaN(n)) return '₹—';
  const neg = n < 0;
  const a = Math.abs(n);
  let s: string;
  if (opts.compact && a >= 100000) s = (a / 100000).toFixed(a >= 1000000 ? 1 : 2).replace(/\.0+$/, '') + 'L';
  else if (opts.compact && a >= 1000) s = (a / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
  else s = Math.round(a).toLocaleString('en-IN');
  return `${neg ? '−' : opts.sign ? '+' : ''}₹${s}`;
}

/** Parses "50k", "1.2 lakh", "₹25,000", "twenty thousand" (basic) into a number. */
export function parseAmount(input: string): number | null {
  const t = input.toLowerCase().replace(/[₹,]/g, '').replace(/rupees?|rs\.?|inr/g, '').trim();
  const words: Record<string, number> = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100 };
  const m = t.match(/(\d+(?:\.\d+)?)\s*(k|thousand|l|lakh|lakhs|lac|cr|crore)?/);
  let base: number | null = null; let unit = '';
  if (m) { base = parseFloat(m[1]); unit = m[2] || ''; }
  else {
    const w = t.match(/(\w+)\s*(thousand|lakh|lakhs|crore)?/);
    if (w && words[w[1]] !== undefined) { base = words[w[1]]; unit = w[2] || ''; }
  }
  if (base === null || isNaN(base)) return null;
  const mult = /^(k|thousand)$/.test(unit) ? 1e3 : /^(l|lakh|lakhs|lac)$/.test(unit) ? 1e5 : /^(cr|crore)$/.test(unit) ? 1e7 : 1;
  return Math.round(base * mult);
}

export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
export const monthKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
export const monthLabel = (m: string) => {
  const [y, mo] = m.split('-').map(Number);
  return new Date(y, mo - 1, 1).toLocaleDateString('en-IN', { month: 'short' });
};
export const dateLabel = (d: string) => {
  const t = today();
  const y = new Date(); y.setDate(y.getDate() - 1);
  const ys = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, '0')}-${String(y.getDate()).padStart(2, '0')}`;
  if (d === t) return 'Today';
  if (d === ys) return 'Yesterday';
  const [yy, mm, dd] = d.split('-').map(Number);
  return new Date(yy, mm - 1, dd).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: yy !== new Date().getFullYear() ? 'numeric' : undefined });
};
export const greeting = () => {
  const h = new Date().getHours();
  return h < 5 ? 'Up late' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};
