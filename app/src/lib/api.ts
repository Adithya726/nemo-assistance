import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { getToken } from './storage';

function defaultBase() {
  if (process.env.EXPO_PUBLIC_API_URL) return process.env.EXPO_PUBLIC_API_URL.replace(/\/$/, '');
  if (Platform.OS === 'web') return 'http://localhost:4000';
  // In Expo Go / dev builds, reach the server on the same machine that serves the bundle.
  const host = (Constants.expoConfig as any)?.hostUri?.split(':')[0];
  if (host) return `http://${host}:4000`;
  return Platform.OS === 'android' ? 'http://10.0.2.2:4000' : 'http://localhost:4000';
}
export const API_URL = defaultBase();

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

let onUnauthorized: (() => void) | null = null;
export const setUnauthorizedHandler = (fn: () => void) => { onUnauthorized = fn; };

export async function api<T = any>(path: string, opts: { method?: string; body?: any; form?: FormData; timeout?: number } = {}): Promise<T> {
  const token = await getToken();
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), opts.timeout ?? 25000);
  let res: Response;
  try {
    res = await fetch(API_URL + path, {
      method: opts.method || (opts.body !== undefined || opts.form ? 'POST' : 'GET'),
      headers, body: opts.form ?? (opts.body !== undefined ? JSON.stringify(opts.body) : undefined), signal: ctrl.signal,
    });
  } catch (e: any) {
    throw new ApiError(0, e?.name === 'AbortError' ? 'Nemo took too long to respond. Check your connection and try again.' : "Can't reach Nemo's server. Check your internet connection.");
  } finally { clearTimeout(timer); }
  let data: any = null;
  try { data = await res.json(); } catch { /* empty body */ }
  if (!res.ok) {
    if (res.status === 401 && token) onUnauthorized?.();
    throw new ApiError(res.status, data?.error || `Something went wrong (${res.status}).`);
  }
  return data as T;
}

// ---- Types ----
export type Tx = { id: number; type: 'income' | 'expense'; amount: number; category: string; description: string; date: string; source: string };
export type Budget = { id: number; category: string; amount: number; spent: number; percent: number; remaining: number };
export type Goal = { id: number; name: string; target: number; saved: number; deadline: string | null; emoji: string; percent: number };
export type Insight = { id: string; mood: 'happy' | 'worried' | 'celebrate' | 'thinking' | 'wave'; title: string; body: string; action?: { label: string; route: string } };
export type Summary = {
  month: string; income: number; incomeIsEstimate: boolean; expense: number; expenseIsEstimate: boolean;
  incomeActual: number; expenseActual: number; estimatedIncome: number; left: number; savingsRate: number | null;
  daysLeft: number; dailyAllowance: number; byCategory: { category: string; amount: number; share: number; estimated: boolean }[];
  budgets: Budget[]; goals: Goal[]; recent: Tx[]; trend: { month: string; income: number; expense: number }[];
  totalSaved: number; hasTransactions: boolean; profileComplete: boolean; savingsBalance: number;
};
export type User = { id: number; email: string; name: string; profile: Record<string, any>; onboarding: Record<string, any> };
export type Conversation = { id: number; title: string; updated_at: string; last_message?: string; message_count?: number };
export type Message = { id: number | string; role: 'user' | 'assistant'; content: string; mood?: string; created_at?: string; pending?: boolean };
export type ParsedTx = { tempId: string; date: string; description: string; amount: number; type: 'income' | 'expense'; category: string };
export type BudgetAlert = { category: string; percent: number; spent: number; amount: number };
