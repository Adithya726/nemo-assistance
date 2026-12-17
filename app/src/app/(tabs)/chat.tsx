import React, { useEffect, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, ScrollView, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Animated, { FadeIn, FadeInDown, FadeInUp, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Nemo, NemoMood } from '../../components/Nemo';
import { Chip, EmptyState, IconButton, Press, Sheet, Skeleton, T, toast } from '../../components/ui';
import { VoiceButton } from '../../components/VoiceButton';
import { api, Conversation, Message } from '../../lib/api';
import { haptic } from '../../lib/haptics';
import { colors, fonts, shadow } from '../../lib/theme';

const SUGGESTIONS = ['How much money do I have left this month?', 'Where am I spending most?', 'How am I doing on my goals?', 'Am I within my budget?', 'How can I save more?', 'Can I afford a ₹15,000 phone?', 'Compare with last month', 'How big should my emergency fund be?'];

function TypingDots() {
  const d = [useSharedValue(0), useSharedValue(0), useSharedValue(0)];
  useEffect(() => { d.forEach((v, i) => { v.value = withDelay(i * 150, withRepeat(withSequence(withTiming(1, { duration: 280 }), withTiming(0, { duration: 280 }), withTiming(0, { duration: 200 })), -1)); }); }, []);
  const s0 = useAnimatedStyle(() => ({ transform: [{ translateY: -d[0].value * 5 }], opacity: 0.4 + d[0].value * 0.6 }));
  const s1 = useAnimatedStyle(() => ({ transform: [{ translateY: -d[1].value * 5 }], opacity: 0.4 + d[1].value * 0.6 }));
  const s2 = useAnimatedStyle(() => ({ transform: [{ translateY: -d[2].value * 5 }], opacity: 0.4 + d[2].value * 0.6 }));
  return (
    <View style={{ flexDirection: 'row', gap: 5, paddingVertical: 6 }}>
      {[s0, s1, s2].map((s, i) => <Animated.View key={i} style={[{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.mintDeep }, s]} />)}
    </View>
  );
}

/** Renders **bold** and bullet lines nicely. */
function RichText({ text, color }: { text: string; color: string }) {
  return (
    <View style={{ gap: 3 }}>
      {text.split('\n').map((line, i) => {
        const bullet = /^\s*[•\-*]\s+/.test(line);
        const clean = line.replace(/^\s*[•\-*]\s+/, '');
        const parts = clean.split(/(\*\*[^*]+\*\*)/g);
        return (
          <View key={i} style={{ flexDirection: 'row', gap: 6 }}>
            {bullet && <T size={15} color={colors.mintDeep} weight="bold">•</T>}
            <T size={15} color={color} style={{ lineHeight: 22, flex: 1 }}>
              {parts.map((p, j) => p.startsWith('**') ? <T key={j} size={15} weight="extrabold" color={color}>{p.slice(2, -2)}</T> : p)}
            </T>
          </View>
        );
      })}
    </View>
  );
}

export default function Chat() {
  const params = useLocalSearchParams<{ q?: string; history?: string }>();
  const [convId, setConvId] = useState<number | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [loadingConv, setLoadingConv] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [mood, setMood] = useState<NemoMood>('wave');
  const listRef = useRef<any>(null);
  const handledQ = useRef<string | null>(null);

  useEffect(() => { if (params.history) setHistoryOpen(true); }, [params.history]);
  useEffect(() => {
    if (params.q && handledQ.current !== params.q) { handledQ.current = params.q; startNew().then(() => send(String(params.q), null)); }
  }, [params.q]);
  useEffect(() => { if (messages.length) setTimeout(() => listRef.current?.scrollToEnd?.({ animated: true }), 80); }, [messages.length, sending]);

  const startNew = async () => { setConvId(null); setMessages([]); setMood('wave'); };

  const openConversation = async (c: Conversation) => {
    setHistoryOpen(false); setLoadingConv(true);
    try {
      const r = await api<{ messages: Message[] }>(`/conversations/${c.id}`);
      setConvId(c.id); setMessages(r.messages);
      const last = [...r.messages].reverse().find(m => m.role === 'assistant');
      setMood((last?.mood as NemoMood) || 'happy');
    } catch (e: any) { toast(e.message, 'error'); }
    finally { setLoadingConv(false); }
  };

  const send = async (text: string, forceConv?: number | null) => {
    const content = text.trim();
    if (!content || sending) return;
    haptic.tap(); setInput('');
    const temp: Message = { id: `u${Date.now()}`, role: 'user', content, pending: true };
    setMessages(m => [...m, temp]); setSending(true); setMood('thinking');
    try {
      let id = forceConv === undefined ? convId : forceConv;
      if (!id) { const r = await api<{ conversation: Conversation }>('/conversations', { body: {} }); id = r.conversation.id; setConvId(id); }
      const [r] = await Promise.all([api<{ userMessage: Message; message: Message }>(`/conversations/${id}/messages`, { body: { content }, timeout: 40000 }), new Promise(res => setTimeout(res, 700))]);
      setMessages(m => [...m.filter(x => x.id !== temp.id), r.userMessage, r.message]);
      const md = (r.message.mood as NemoMood) || 'happy';
      setMood(md); if (md === 'celebrate') haptic.success(); else if (md === 'worried') haptic.warning(); else haptic.tap();
    } catch (e: any) {
      setMessages(m => m.map(x => x.id === temp.id ? { ...x, pending: false, failed: true } as any : x));
      setMood('worried'); toast(e.message, 'error');
    } finally { setSending(false); }
  };

  const retry = (m: Message) => { setMessages(ms => ms.filter(x => x.id !== m.id)); send(m.content); };
  const empty = !messages.length && !loadingConv;

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 6, gap: 10 }}>
        <Nemo size={52} mood={sending ? 'thinking' : mood} sparkles={false} />
        <View style={{ flex: 1 }}>
          <T size={19} weight="extrabold">Nemo</T>
          <T size={12} weight="semibold" color={sending ? colors.mintDeep : colors.sub}>{sending ? 'thinking…' : 'your money buddy · online'}</T>
        </View>
        <IconButton icon="🕘" label="Conversation history" onPress={() => setHistoryOpen(true)} />
        <IconButton icon="✏️" label="New chat" onPress={() => { haptic.medium(); startNew(); }} />
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }} keyboardVerticalOffset={0}>
        {loadingConv ? <View style={{ padding: 20, gap: 12 }}><Skeleton w="70%" h={60} r={20} /><Skeleton w="60%" h={44} r={20} style={{ alignSelf: 'flex-end' }} /><Skeleton w="80%" h={90} r={20} /></View>
          : empty ? (
            <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 30, alignItems: 'center' }} keyboardShouldPersistTaps="handled">
              <Animated.View entering={FadeIn.duration(500)} style={{ alignItems: 'center', marginTop: 10 }}>
                <Nemo size={170} mood={mood} jar />
                <T size={24} weight="extrabold" center style={{ marginTop: 10 }}>Ask me anything about your money</T>
                <T size={14} color={colors.sub} center style={{ marginTop: 6, maxWidth: 320 }}>I use your real income, spending, budgets and goals — never made-up numbers.</T>
              </Animated.View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center', marginTop: 22 }}>
                {SUGGESTIONS.map((s, i) => (
                  <Animated.View key={s} entering={FadeInUp.delay(150 + i * 60).springify()}>
                    <Press onPress={() => send(s)} haptics="select" style={{ backgroundColor: '#fff', borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10, borderWidth: 1, borderColor: colors.line }}>
                      <T size={13} weight="semibold">{s}</T>
                    </Press>
                  </Animated.View>
                ))}
              </View>
            </ScrollView>
          ) : (
            <FlatList ref={listRef} data={messages} keyExtractor={m => String(m.id)} contentContainerStyle={{ padding: 16, paddingBottom: 12, gap: 12 }}
              onContentSizeChange={() => listRef.current?.scrollToEnd?.({ animated: true })}
              renderItem={({ item: m }) => m.role === 'user' ? (
                <Animated.View entering={FadeInDown.springify().damping(16)} style={{ alignSelf: 'flex-end', maxWidth: '82%' }}>
                  <View style={{ backgroundColor: colors.navy, borderRadius: 22, borderBottomRightRadius: 6, paddingHorizontal: 16, paddingVertical: 11, opacity: m.pending ? 0.75 : 1 }}>
                    <T size={15} color="#fff" style={{ lineHeight: 21 }}>{m.content}</T>
                  </View>
                  {(m as any).failed && <Press onPress={() => retry(m)} style={{ alignSelf: 'flex-end', marginTop: 4 }}><T size={12} weight="bold" color={colors.danger}>Not sent · Tap to retry</T></Press>}
                </Animated.View>
              ) : (
                <Animated.View entering={FadeInDown.springify().damping(16)} style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, maxWidth: '88%' }}>
                  <Nemo size={34} mood={(m.mood as NemoMood) || 'happy'} interactive={false} sparkles={false} />
                  <View style={[{ flex: 1, backgroundColor: '#fff', borderRadius: 22, borderBottomLeftRadius: 6, paddingHorizontal: 16, paddingVertical: 12, borderWidth: 1, borderColor: colors.line }, shadow(1)]}>
                    <RichText text={m.content} color={colors.text} />
                  </View>
                </Animated.View>
              )}
              ListFooterComponent={sending ? (
                <Animated.View entering={FadeIn} style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, marginTop: 12 }}>
                  <Nemo size={34} mood="thinking" interactive={false} sparkles={false} />
                  <View style={{ backgroundColor: '#fff', borderRadius: 22, borderBottomLeftRadius: 6, paddingHorizontal: 16, paddingVertical: 10, borderWidth: 1, borderColor: colors.line }}><TypingDots /></View>
                </Animated.View>
              ) : undefined}
            />
          )}

        {!empty && !sending && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 8, paddingBottom: 8 }} style={{ flexGrow: 0 }} keyboardShouldPersistTaps="handled">
            {SUGGESTIONS.slice(0, 6).map(s => <Chip key={s} label={s} onPress={() => send(s)} />)}
          </ScrollView>
        )}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingTop: 6, paddingBottom: 106 }}>
          <View style={[{ flex: 1, flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 26, borderWidth: 1.5, borderColor: colors.line, paddingLeft: 18, paddingRight: 6, minHeight: 52 }, shadow(1)]}>
            <TextInput value={input} onChangeText={setInput} placeholder="Ask Nemo…" placeholderTextColor={colors.faint} onSubmitEditing={() => send(input)} returnKeyType="send" multiline={false} maxLength={2000}
              style={[{ flex: 1, fontFamily: fonts.medium, fontSize: 15, color: colors.text, paddingVertical: 12 }, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : null]} />
            <VoiceButton compact onText={t => setInput(t)} />
          </View>
          <Press onPress={() => send(input)} disabled={!input.trim() || sending} haptics="medium" accessibilityLabel="Send"
            style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: input.trim() ? colors.mintDeep : colors.line, alignItems: 'center', justifyContent: 'center' }}>
            <T size={20} color="#fff" weight="extrabold">↑</T>
          </Press>
        </View>
      </KeyboardAvoidingView>
      <HistorySheet visible={historyOpen} onClose={() => { setHistoryOpen(false); if (params.history) router.setParams({ history: undefined }); }} onOpen={openConversation} currentId={convId} onDeletedCurrent={startNew} onNew={() => { setHistoryOpen(false); startNew(); }} />
    </SafeAreaView>
  );
}

function HistorySheet({ visible, onClose, onOpen, currentId, onDeletedCurrent, onNew }: { visible: boolean; onClose: () => void; onOpen: (c: Conversation) => void; currentId: number | null; onDeletedCurrent: () => void; onNew: () => void }) {
  const [list, setList] = useState<Conversation[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<number | null>(null);
  const load = async () => { setError(null); try { setList((await api<{ conversations: Conversation[] }>('/conversations')).conversations); } catch (e: any) { setError(e.message); } };
  useEffect(() => { if (visible) { setList(null); load(); setConfirm(null); } }, [visible]);
  const del = async (c: Conversation) => {
    if (confirm !== c.id) { setConfirm(c.id); haptic.warning(); return; }
    try { await api(`/conversations/${c.id}`, { method: 'DELETE' }); haptic.success(); setList(l => l?.filter(x => x.id !== c.id) || null); if (c.id === currentId) onDeletedCurrent(); }
    catch (e: any) { toast(e.message, 'error'); }
  };
  return (
    <Sheet visible={visible} onClose={onClose} title="Conversations">
      <Press onPress={onNew} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.mintSoft, borderRadius: 18, padding: 14, marginBottom: 12 }}>
        <T size={18}>✏️</T><T weight="bold" color={colors.mintDark}>Start a new chat</T>
      </Press>
      {error ? <EmptyState mood="worried" title="Couldn't load chats" body={error} action="Retry" onAction={load} />
        : !list ? <View style={{ gap: 10 }}><Skeleton h={64} r={18} /><Skeleton h={64} r={18} /><Skeleton h={64} r={18} /></View>
          : !list.length ? <EmptyState mood="sleepy" title="No conversations yet" body="Ask me something and it'll show up here." />
            : list.map(c => (
              <Animated.View key={c.id} entering={FadeIn} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#fff', borderRadius: 18, padding: 14, marginBottom: 8, borderWidth: c.id === currentId ? 1.5 : 1, borderColor: c.id === currentId ? colors.mint : colors.line }}>
                <Press onPress={() => onOpen(c)} style={{ flex: 1 }} haptics="select">
                  <T weight="bold" numberOfLines={1}>{c.title}</T>
                  <T size={12} color={colors.sub} numberOfLines={1}>{c.last_message || 'Empty'} · {new Date(c.updated_at.replace(' ', 'T') + 'Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</T>
                </Press>
                <Press onPress={() => del(c)} accessibilityLabel="Delete conversation" style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12, backgroundColor: confirm === c.id ? colors.coralSoft : 'transparent' }}>
                  <T size={confirm === c.id ? 12 : 16} weight="bold" color={colors.danger}>{confirm === c.id ? 'Delete?' : '🗑'}</T>
                </Press>
              </Animated.View>
            ))}
    </Sheet>
  );
}
