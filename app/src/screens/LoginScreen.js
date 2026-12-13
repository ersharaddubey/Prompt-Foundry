import * as Sentry from '@sentry/react-native';
import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet, Alert,
  ActivityIndicator, ScrollView, KeyboardAvoidingView, Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { COLORS } from '../constants/config';
import GlassCard from '../components/GlassCard';

export default function LoginScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { login, register, puterLogin } = useAuth();
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [puterLoading, setPuterLoading] = useState(false);

  const handleEmailAuth = async () => {
    const cleanEmail = email.trim().toLowerCase();
    if (mode === 'register' && !name.trim()) {
      Alert.alert('Name required', 'Please enter your name.');
      return;
    }
    if (!cleanEmail || !/^\S+@\S+\.\S+$/.test(cleanEmail)) {
      Alert.alert('Valid email required', 'Please enter a valid email address.');
      return;
    }
    if (!password || password.length < 6) {
      Alert.alert('Password required', 'Password must be at least 6 characters.');
      return;
    }

    setLoading(true);
    try {
      if (mode === 'register') await register(name.trim(), cleanEmail, password);
      else await login(cleanEmail, password);
      router.replace('/(tabs)');
    } catch (err) {
      Sentry.captureException(err);
      Alert.alert(
        mode === 'register' ? 'Registration failed' : 'Login failed',
        err.response?.data?.message || err.message || 'Please try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handlePuterLogin = async () => {
    setPuterLoading(true);
    try {
      await puterLogin();
      router.replace('/(tabs)');
    } catch (err) {
      Sentry.captureException(err);
      Alert.alert('Puter sign-in failed', err.response?.data?.message || err.message || 'Could not sign in with Puter.');
    } finally {
      setPuterLoading(false);
    }
  };

  const isRegister = mode === 'register';

  return (
    <KeyboardAvoidingView
      style={styles.keyboard}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={[
          styles.container,
          { paddingTop: insets.top + 18, paddingBottom: insets.bottom + 28 },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <TouchableOpacity onPress={() => router.back()} style={styles.back}>
          <Text style={styles.backText}>← Back</Text>
        </TouchableOpacity>

        <View style={styles.hero}>
          <View style={styles.logo}><Text style={styles.logoText}>PF</Text></View>
          <Text style={styles.brand}>Prompt Foundry</Text>
          <Text style={styles.tagline}>Your creative studio starts here</Text>
        </View>

        <GlassCard style={styles.sheet} intensity={45} radius={30}>
          <View style={styles.sheetInner}>
            <View style={styles.handle} />
            <Text style={styles.title}>{isRegister ? 'Create your account' : 'Welcome back'}</Text>
            <Text style={styles.sub}>
              {isRegister
                ? 'Register with your email to access Prompt Foundry.'
                : 'Sign in with your Prompt Foundry email and password.'}
            </Text>

            <View style={styles.modeSwitch}>
              <TouchableOpacity
                style={[styles.modeButton, !isRegister && styles.modeActive]}
                onPress={() => setMode('login')}
                disabled={loading}
              >
                <Text style={[styles.modeText, !isRegister && styles.modeTextActive]}>Login</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modeButton, isRegister && styles.modeActive]}
                onPress={() => setMode('register')}
                disabled={loading}
              >
                <Text style={[styles.modeText, isRegister && styles.modeTextActive]}>Register</Text>
              </TouchableOpacity>
            </View>

            {isRegister && (
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Full name</Text>
                <TextInput
                  value={name}
                  onChangeText={setName}
                  placeholder="Enter your name"
                  placeholderTextColor={COLORS.textSecondary}
                  style={styles.input}
                  autoCapitalize="words"
                  autoComplete="name"
                  returnKeyType="next"
                />
              </View>
            )}

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Email address</Text>
              <TextInput
                value={email}
                onChangeText={setEmail}
                placeholder="you@example.com"
                placeholderTextColor={COLORS.textSecondary}
                style={styles.input}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                textContentType="emailAddress"
                returnKeyType="next"
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Password</Text>
              <TextInput
                value={password}
                onChangeText={setPassword}
                placeholder="At least 6 characters"
                placeholderTextColor={COLORS.textSecondary}
                style={styles.input}
                secureTextEntry
                autoCapitalize="none"
                autoComplete={isRegister ? 'new-password' : 'password'}
                textContentType={isRegister ? 'newPassword' : 'password'}
                returnKeyType="done"
                onSubmitEditing={handleEmailAuth}
              />
            </View>

            <TouchableOpacity
              style={[styles.btn, loading && styles.disabled]}
              onPress={handleEmailAuth}
              disabled={loading || puterLoading}
              activeOpacity={0.85}
            >
              <Text style={styles.btnText}>
                {loading ? 'Please wait…' : isRegister ? 'Create account' : 'Sign in'}
              </Text>
              <View style={styles.btnArrow}>
                {loading
                  ? <ActivityIndicator color="#fff" />
                  : <Ionicons name="arrow-forward" size={20} color="#fff" />}
              </View>
            </TouchableOpacity>

            <View style={styles.separator}>
              <View style={styles.separatorLine} />
              <Text style={styles.separatorText}>OR</Text>
              <View style={styles.separatorLine} />
            </View>

            <TouchableOpacity
              style={[styles.puterBtn, puterLoading && styles.disabled]}
              onPress={handlePuterLogin}
              disabled={puterLoading || loading}
              activeOpacity={0.85}
            >
              {puterLoading
                ? <ActivityIndicator color="#fff" />
                : <Ionicons name="cloud-outline" size={19} color="#fff" />}
              <Text style={styles.puterBtnText}>
                {puterLoading ? 'Connecting to Puter…' : 'Continue with Puter'}
              </Text>
            </TouchableOpacity>

            <Text style={styles.foot}>
              Email accounts use Prompt Foundry authentication. Puter sign-in is a separate option for your Puter account.
            </Text>
          </View>
        </GlassCard>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  keyboard: { flex: 1 },
  container: { flexGrow: 1, backgroundColor: 'transparent', paddingHorizontal: 20 },
  back: { marginBottom: 4, alignSelf: 'flex-start' },
  backText: { color: COLORS.textSecondary, fontSize: 15 },
  hero: { alignItems: 'center', justifyContent: 'center', paddingVertical: 22 },
  logo: { width: 72, height: 72, borderRadius: 23, backgroundColor: COLORS.primary, alignItems: 'center', justifyContent: 'center', marginBottom: 12, shadowColor: COLORS.primary, shadowOpacity: 0.5, shadowRadius: 20, shadowOffset: { width: 0, height: 8 }, elevation: 10 },
  logoText: { color: '#fff', fontSize: 29, fontWeight: '800' },
  brand: { color: COLORS.text, fontSize: 22, fontWeight: '700', letterSpacing: 0.5 },
  tagline: { color: COLORS.textSecondary, fontSize: 12, marginTop: 5 },
  sheet: { alignSelf: 'stretch' },
  sheetInner: { padding: 22 },
  handle: { alignSelf: 'center', width: 56, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.7)', marginBottom: 20 },
  title: { color: COLORS.text, fontSize: 25, fontWeight: '700', marginBottom: 8 },
  sub: { color: COLORS.textSecondary, fontSize: 13, lineHeight: 20, marginBottom: 18 },
  modeSwitch: { flexDirection: 'row', padding: 4, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.08)', marginBottom: 18 },
  modeButton: { flex: 1, paddingVertical: 11, borderRadius: 11, alignItems: 'center' },
  modeActive: { backgroundColor: COLORS.primary },
  modeText: { color: COLORS.textSecondary, fontSize: 14, fontWeight: '600' },
  modeTextActive: { color: '#fff' },
  fieldGroup: { marginBottom: 14 },
  label: { color: COLORS.text, fontSize: 12, fontWeight: '600', marginBottom: 7 },
  input: { color: COLORS.text, fontSize: 14, paddingHorizontal: 15, paddingVertical: 13, borderRadius: 13, borderWidth: 1, borderColor: 'rgba(255,255,255,0.16)', backgroundColor: 'rgba(0,0,0,0.16)' },
  btn: { backgroundColor: '#fff', borderRadius: 28, paddingVertical: 7, paddingLeft: 22, paddingRight: 7, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 5 },
  btnText: { color: '#000', fontWeight: '700', fontSize: 15 },
  btnArrow: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.6 },
  separator: { flexDirection: 'row', alignItems: 'center', gap: 12, marginVertical: 18 },
  separatorLine: { flex: 1, height: 1, backgroundColor: 'rgba(255,255,255,0.16)' },
  separatorText: { color: COLORS.textSecondary, fontSize: 11, fontWeight: '600' },
  puterBtn: { minHeight: 48, borderRadius: 25, borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)', backgroundColor: 'rgba(255,255,255,0.08)', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 16 },
  puterBtnText: { color: COLORS.text, fontSize: 14, fontWeight: '700' },
  foot: { color: COLORS.textSecondary, fontSize: 10, lineHeight: 16, textAlign: 'center', marginTop: 16 },
});
