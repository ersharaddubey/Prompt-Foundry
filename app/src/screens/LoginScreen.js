import * as Sentry from '@sentry/react-native';
import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Alert, ActivityIndicator } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { COLORS } from '../constants/config';
import GlassCard from '../components/GlassCard';

export default function LoginScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { puterLogin } = useAuth();
  const [loading, setLoading] = useState(false);

  const handlePuterLogin = async () => {
    setLoading(true);
    try {
      await puterLogin();
      router.replace('/(tabs)');
    } catch (err) {
      Sentry.captureException(err);
      Alert.alert('Sign-in failed', err.response?.data?.message || err.message || 'Could not sign in with Puter.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top + 20, paddingBottom: insets.bottom + 24 }]}>
      <TouchableOpacity onPress={() => router.back()} style={styles.back}>
        <Text style={styles.backText}>← Back</Text>
      </TouchableOpacity>

      <View style={styles.hero}>
        <View style={styles.logo}><Text style={styles.logoText}>PF</Text></View>
        <Text style={styles.brand}>Prompt Foundry</Text>
      </View>

      <GlassCard style={styles.sheet} intensity={45} radius={30}>
        <View style={styles.sheetInner}>
          <View style={styles.handle} />
          <Text style={styles.title}>Sign in for{'\n'}Creative Success</Text>
          <Text style={styles.sub}>Use one Puter account to sign in and create AI images. No separate Prompt Foundry password is required.</Text>
          <TouchableOpacity style={[styles.btn, loading && { opacity: 0.65 }]} onPress={handlePuterLogin} disabled={loading} activeOpacity={0.85}>
            <Text style={styles.btnText}>{loading ? 'Connecting securely…' : 'Continue with Puter'}</Text>
            <View style={styles.btnArrow}>
              {loading ? <ActivityIndicator color="#fff" /> : <Ionicons name="arrow-forward" size={20} color="#fff" />}
            </View>
          </TouchableOpacity>
          <Text style={styles.foot}>Puter may ask you to authorize Prompt Foundry once. Your AI usage and generated-image storage belong to your Puter account.</Text>
        </View>
      </GlassCard>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'transparent', paddingHorizontal: 20 },
  back: { marginBottom: 10 },
  backText: { color: COLORS.textSecondary, fontSize: 15 },
  hero: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  logo: { width: 84, height: 84, borderRadius: 26, backgroundColor: COLORS.primary, alignItems: 'center', justifyContent: 'center', marginBottom: 16, shadowColor: COLORS.primary, shadowOpacity: 0.6, shadowRadius: 24, shadowOffset: { width: 0, height: 8 }, elevation: 12 },
  logoText: { color: '#fff', fontSize: 32, fontWeight: '800' },
  brand: { color: COLORS.text, fontSize: 22, fontWeight: '700', letterSpacing: 0.5 },
  sheet: { alignSelf: 'stretch' },
  sheetInner: { padding: 24 },
  handle: { alignSelf: 'center', width: 56, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.7)', marginBottom: 20 },
  title: { color: COLORS.text, fontSize: 26, fontWeight: '700', marginBottom: 10 },
  sub: { color: COLORS.textSecondary, fontSize: 14, lineHeight: 21, marginBottom: 24 },
  btn: { backgroundColor: '#fff', borderRadius: 30, paddingVertical: 8, paddingLeft: 24, paddingRight: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  btnText: { color: '#000', fontWeight: '700', fontSize: 15 },
  btnArrow: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center' },
  foot: { color: COLORS.textSecondary, fontSize: 11, lineHeight: 17, textAlign: 'center', marginTop: 18 },
});
