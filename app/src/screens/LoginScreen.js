import { themed } from '../utils/themed';
import * as Sentry from '@sentry/react-native';
import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Alert, ActivityIndicator, ScrollView, KeyboardAvoidingView, Platform, Linking } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { COLORS, SHORT_BASE } from '../constants/config';
import GlassCard from '../components/GlassCard';
import AdSlot from '../components/AdSlot';

export default function LoginScreen() {
  const router = useRouter();
  const { back } = useLocalSearchParams();
  const insets = useSafeAreaInsets();
  const { login, register } = useAuth();
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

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
      // Return to the screen that asked for login, so a game invite code is kept.
      if (back && router.canGoBack()) router.back();
      else router.replace('/(tabs)');
    } catch (err) {
      Sentry.captureException(err);
      Alert.alert(
        mode === 'register' ? 'Registration failed' : 'Login failed',
        mode === 'register'
          ? err.response?.data?.message || err.message || 'Please try again.'
          : 'Login failed. Please check your details and try again.'
      );
    } finally {
      setLoading(false);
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
                  placeholderTextColor={COLORS.placeholder}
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
                placeholderTextColor={COLORS.placeholder}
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
                placeholderTextColor={COLORS.placeholder}
                style={styles.input}
                secureTextEntry
                autoCapitalize="none"
                autoComplete={isRegister ? 'new-password' : 'password'}
                textContentType={isRegister ? 'newPassword' : 'password'}
                returnKeyType="done"
                onSubmitEditing={handleEmailAuth}
              />
            </View>

            {!isRegister && (
              <TouchableOpacity
                style={styles.forgot}
                onPress={() => router.push({ pathname: '/forgot-password', params: { email: email.trim() } })}
                disabled={loading}
                hitSlop={8}
              >
                <Text style={styles.forgotText}>Forgot password?</Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={[styles.btn, loading && styles.disabled]}
              onPress={handleEmailAuth}
              disabled={loading}
              activeOpacity={0.85}
            >
              <Text style={styles.btnText}>
                {loading ? 'Please wait…' : isRegister ? 'Create account' : 'Sign in'}
              </Text>
              <View style={styles.btnArrow}>
                {loading
                  ? <ActivityIndicator color={COLORS.onPrimary} />
                  : <Ionicons name="arrow-forward" size={20} color={COLORS.text} />}
              </View>
            </TouchableOpacity>

          </View>
        </GlassCard>
      <TouchableOpacity onPress={() => Linking.openURL(`${SHORT_BASE}/terms.html`)} style={{ paddingTop: 14, alignItems: 'center' }}>
          <Text style={{ color: '#98A1AB', textAlign: 'center' }}>By continuing you agree to the <Text style={{ textDecorationLine: 'underline' }}>Terms of Service</Text></Text>
        </TouchableOpacity>
      <TouchableOpacity onPress={() => Linking.openURL(`${SHORT_BASE}/privacy.html`)} style={{ padding: 14, alignItems: 'center' }}>
          <Text style={{ color: '#98A1AB', textDecorationLine: 'underline' }}>Privacy Policy</Text>
        </TouchableOpacity>
        <AdSlot placement="login" />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create(themed({
  keyboard: { flex: 1 },
  container: { flexGrow: 1, backgroundColor: 'transparent', paddingHorizontal: 20 },
  back: { marginBottom: 4, alignSelf: 'flex-start' },
  backText: { color: COLORS.textSecondary, fontSize: 15 },
  hero: { alignItems: 'center', justifyContent: 'center', paddingVertical: 22 },
  logo: { width: 72, height: 72, borderRadius: 23, backgroundColor: COLORS.primary, alignItems: 'center', justifyContent: 'center', marginBottom: 12, shadowColor: COLORS.primary, shadowOpacity: 0.5, shadowRadius: 20, shadowOffset: { width: 0, height: 8 }, elevation: 10 },
  logoText: { color: COLORS.onPrimary, fontSize: 29, fontWeight: '800' },
  brand: { color: COLORS.text, fontSize: 22, fontWeight: '700', letterSpacing: 0.5 },
  tagline: { color: COLORS.textSecondary, fontSize: 12, marginTop: 5 },
  sheet: { alignSelf: 'stretch' },
  sheetInner: { padding: 22 },
  handle: { alignSelf: 'center', width: 56, height: 4, borderRadius: 2, backgroundColor: COLORS.border, marginBottom: 20 },
  title: { color: COLORS.text, fontSize: 25, fontWeight: '700', marginBottom: 8 },
  sub: { color: COLORS.textSecondary, fontSize: 13, lineHeight: 20, marginBottom: 18 },
  modeSwitch: { flexDirection: 'row', padding: 4, borderRadius: 14, backgroundColor: COLORS.cardStrong, marginBottom: 18 },
  modeButton: { flex: 1, paddingVertical: 11, borderRadius: 11, alignItems: 'center' },
  modeActive: { backgroundColor: COLORS.primary },
  modeText: { color: COLORS.textSecondary, fontSize: 14, fontWeight: '600' },
  modeTextActive: { color: COLORS.onPrimary },
  fieldGroup: { marginBottom: 14 },
  label: { color: COLORS.text, fontSize: 12, fontWeight: '600', marginBottom: 7 },
  input: { color: COLORS.text, fontSize: 14, paddingHorizontal: 15, paddingVertical: 13, borderRadius: 13, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.cardStrong },
  btn: { backgroundColor: COLORS.primary, borderRadius: 28, paddingVertical: 7, paddingLeft: 22, paddingRight: 7, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 5 },
  btnText: { color: COLORS.onPrimary, fontWeight: '700', fontSize: 15 },
  btnArrow: { width: 42, height: 42, borderRadius: 21, backgroundColor: COLORS.bg, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.6 },
  forgot: { alignSelf: 'flex-end', marginBottom: 12, marginTop: -2 },
  forgotText: { color: COLORS.text, fontSize: 13, fontWeight: '600' },
}));
