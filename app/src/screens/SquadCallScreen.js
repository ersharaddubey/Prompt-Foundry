import { themed } from '../utils/themed';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, PermissionsAndroid, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StreamCall, StreamVideo, StreamVideoClient, callManager, useCallStateHooks } from '@stream-io/video-react-native-sdk';
import api from '../api/client';
import { COLORS } from '../constants/config';
import AdSlot from '../components/AdSlot';

async function askForMic() {
  if (Platform.OS !== 'android') return true;
  const result = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO);
  return result === PermissionsAndroid.RESULTS.GRANTED;
}

function CallRoom({ onLeave }) {
  const { useParticipants, useMicrophoneState } = useCallStateHooks();
  const participants = useParticipants();
  const { microphone, isMute } = useMicrophoneState();

  return (
    <>
      <FlatList
        data={participants}
        keyExtractor={(p) => p.sessionId}
        contentContainerStyle={{ padding: 16, gap: 10 }}
        renderItem={({ item }) => (
          <View style={[styles.row, item.isSpeaking && styles.speaking]}>
            <Ionicons name="person-circle-outline" size={28} color={COLORS.primary} />
            <Text style={styles.name} numberOfLines={1}>{item.name || 'Player'}</Text>
          </View>
        )}
      />
      <View style={styles.controls}>
        <TouchableOpacity style={styles.button} onPress={() => microphone.toggle()} accessibilityLabel={isMute ? 'Unmute' : 'Mute'}>
          <Ionicons name={isMute ? 'mic-off' : 'mic'} size={26} color={COLORS.onPrimary} />
        </TouchableOpacity>
        <TouchableOpacity style={[styles.button, styles.leave]} onPress={onLeave} accessibilityLabel="Leave call">
          <Ionicons name="call" size={26} color={COLORS.text} />
        </TouchableOpacity>
      </View>
    </>
  );
}

export default function SquadCallScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { teamId } = useLocalSearchParams();
  const [session, setSession] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    let client;
    let call;

    const stop = async () => {
      const activeCall = call;
      const activeClient = client;
      call = undefined;
      client = undefined;
      if (!activeClient) return;
      try { await activeCall?.leave(); } catch (_) {}
      try { await activeClient.disconnectUser(); } catch (_) {}
      callManager.stop();
    };

    (async () => {
      try {
        if (!(await askForMic())) throw new Error('Allow the microphone to join the call.');
        const { data } = await api.get('/blue-tick/team/call-token', { params: { teamId } });
        if (cancelled) return;
        client = new StreamVideoClient({ apiKey: data.apiKey, user: data.user, token: data.token });
        call = client.call('default', data.callId);
        await call.camera.disable();
        callManager.start({ audioRole: 'communicator', deviceEndpointType: 'speaker' });
        await call.join({ create: true });
        if (cancelled) return;
        setSession({ client, call, title: data.teamName });
      } catch (e) {
        if (!cancelled) setError(e.response?.data?.message || e.message || 'Could not join the call.');
      } finally {
        // The screen was closed while we were still connecting.
        if (cancelled) await stop();
      }
    })();

    return () => {
      cancelled = true;
      stop();
    };
  }, [teamId]);

  return (
    <View style={[styles.screen, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} hitSlop={12} accessibilityLabel="Back">
          <Ionicons name="chevron-back" size={24} color={COLORS.primary} />
        </TouchableOpacity>
        <Text style={styles.title} numberOfLines={1}>{session?.title || 'Squad call'}</Text>
      </View>
      <AdSlot placement="call" format="mobile" />
      {session ? (
        <StreamVideo client={session.client}>
          <StreamCall call={session.call}>
            <CallRoom onLeave={() => router.back()} />
          </StreamCall>
        </StreamVideo>
      ) : (
        <View style={styles.center}>
          {error ? <Text style={styles.message}>{error}</Text> : <ActivityIndicator color={COLORS.primary} />}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create(themed({
  screen: { flex: 1, backgroundColor: COLORS.bg },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  title: { flex: 1, color: COLORS.text, fontSize: 20, fontWeight: '700' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  message: { color: COLORS.textSecondary, fontSize: 16, textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.card },
  speaking: { borderColor: COLORS.success },
  name: { flex: 1, color: COLORS.text, fontSize: 16, fontWeight: '600' },
  controls: { flexDirection: 'row', justifyContent: 'center', gap: 24, padding: 20 },
  button: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.primary },
  leave: { backgroundColor: COLORS.danger },
}));
