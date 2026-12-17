import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'nemo_token';
let cached: string | null | undefined;
export async function getToken() {
  if (cached !== undefined) return cached;
  cached = Platform.OS === 'web' ? await AsyncStorage.getItem(KEY) : await SecureStore.getItemAsync(KEY);
  return cached;
}
export async function setToken(t: string | null) {
  cached = t;
  if (Platform.OS === 'web') { if (t) await AsyncStorage.setItem(KEY, t); else await AsyncStorage.removeItem(KEY); return; }
  if (t) await SecureStore.setItemAsync(KEY, t); else await SecureStore.deleteItemAsync(KEY);
}
export const kv = {
  get: async <T,>(k: string, fallback: T): Promise<T> => { try { const v = await AsyncStorage.getItem(k); return v ? JSON.parse(v) : fallback; } catch { return fallback; } },
  set: (k: string, v: any) => AsyncStorage.setItem(k, JSON.stringify(v)),
};
