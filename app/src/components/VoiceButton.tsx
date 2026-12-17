import React, { useState } from 'react';
import { Platform, View } from 'react-native';
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder } from 'expo-audio';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming, cancelAnimation } from 'react-native-reanimated';
import { Press, T, toast } from './ui';
import { api } from '../lib/api';
import { haptic } from '../lib/haptics';
import { colors } from '../lib/theme';

/** Tap to record, tap again to stop. Audio is transcribed on the server (Gemini). */
export function VoiceButton({ onText, compact }: { onText: (t: string) => void; compact?: boolean }) {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [state, setState] = useState<'idle' | 'recording' | 'working'>('idle');
  const pulse = useSharedValue(0);
  const st = useAnimatedStyle(() => ({ transform: [{ scale: 1 + pulse.value * 0.25 }], opacity: 0.5 - pulse.value * 0.5 }));

  const start = async () => {
    try {
      const p = await requestRecordingPermissionsAsync();
      if (!p.granted) { toast('Microphone permission is needed for voice answers.', 'warn'); return; }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      haptic.medium(); setState('recording');
      pulse.value = withRepeat(withTiming(1, { duration: 900 }), -1);
    } catch { toast("Couldn't start the microphone. You can type instead.", 'error'); setState('idle'); }
  };
  const stop = async () => {
    cancelAnimation(pulse); pulse.value = 0;
    setState('working'); haptic.tap();
    try {
      await recorder.stop();
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {});
      const uri = recorder.uri;
      if (!uri) throw new Error('No audio captured.');
      const form = new FormData();
      if (Platform.OS === 'web') { const blob = await (await fetch(uri)).blob(); form.append('audio', blob, 'answer.webm'); }
      else form.append('audio', { uri, name: 'answer.m4a', type: 'audio/m4a' } as any);
      const r = await api<{ text: string }>('/voice/transcribe', { form, timeout: 40000 });
      haptic.success(); onText(r.text);
    } catch (e: any) { toast(e.message || "I couldn't catch that. Try again or type it.", 'error'); }
    finally { setState('idle'); }
  };
  const size = compact ? 44 : 64;
  return (
    <View style={{ alignItems: 'center', gap: 6, flexDirection: compact ? 'row' : 'column' }}>
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        {state === 'recording' && <Animated.View style={[{ position: 'absolute', width: size, height: size, borderRadius: size, backgroundColor: colors.coral }, st]} />}
        <Press onPress={state === 'idle' ? start : state === 'recording' ? stop : undefined} haptics="none" accessibilityLabel={state === 'recording' ? 'Stop recording' : 'Answer by voice'}
          style={{ width: size, height: size, borderRadius: size, backgroundColor: state === 'recording' ? colors.coral : compact ? '#fff' : colors.navy, alignItems: 'center', justifyContent: 'center', borderWidth: compact ? 1 : 0, borderColor: colors.line }}>
          <T size={compact ? 18 : 24}>{state === 'working' ? '⏳' : state === 'recording' ? '⏹' : '🎙️'}</T>
        </Press>
      </View>
      {!compact && <T size={12} weight="semibold" color={colors.sub}>{state === 'recording' ? 'Listening… tap to stop' : state === 'working' ? 'Understanding…' : 'Tap to answer by voice'}</T>}
    </View>
  );
}
