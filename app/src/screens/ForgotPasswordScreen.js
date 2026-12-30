import { themed } from '../utils/themed';
import React, { useEffect, useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet, Alert,
  ActivityIndicator, ScrollView, KeyboardAvoidingView, Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import api from '../api/client';
import { COLORS } from '../constants/config';
import GlassCard from '../components/GlassCard';
import AdSlot from '../components/AdSlot';

const RESEND_SECONDS = 60;

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams();
  const [step, setStep] = useState('email'); // 'email' -> 'reset'
  const [email, setEmail] = useState(typeof params.email === 'string' ? params.email : '');
  const [otp, setOtp] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const cleanEmail = email.trim().toLowerCase();
  const errorText = (e) => e.response?.data?.message || e.message || 'Please try again.';

  const sendCode = async () => {
    if (!/^\S+@\S+\.\S+$/.test(cleanEmail)) {
      Alert.alert('Valid email required', 'Please enter the email you registered with.');
      return;
    }
    setLoading(true);
    try {
      const { data } = await api.post('/auth/forgot-password', { email: cleanEmail });
      setCooldown(Number(data?.resendAfter) || RESEND_SECONDS);
      setOtp('');
      setStep('reset');
    } catch (e) {
      Alert.alert('Could not send code', errorText(e));
    } finally {
      setLoading(false);
    }
  };

  const resetPassword = async () => {
    if (!/^\d{6}$/.test(otp)) {
      Alert.alert('Enter the code', 'Type the 6-digit code we emailed you.');
      return;
    }
    if (password.length < 6) {
      Alert.alert('Password too short', 'Password must be at least 6 characters.');
      return;
    }
    if (password !== confirm) {
      Alert.alert('Passwords do not match', 'Please type the same password in both fields.');
      return;
    }
    setLoading(true);
    try {
      await api.post('/auth/reset-password', { email: cleanEmail, otp, password });
      Alert.alert('Password updated', 'Now log in with your new password.', [
        { text: 'Login', onPress: () => router.back() },
      ]);
    } catch (e) {
      Alert.alert('Could not reset password', errorText(e));
    } finally {
      setLoading(false);
    }
  };

  const isEmailStep = step === 'email';

  return (
    <KeyboardAvoidingView style={styles.keyboard} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={[styles.container, { paddingTop: insets.top + 18, paddingBottom: insets.bottom + 28 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <TouchableOpacity onPress={() => (isEmailStep ? router.back() : setStep('email'))} style={styles.back}>
          <Text style={styles.backText}>← Back</Text>
        </TouchableOpacity>

        <View style={styles.hero}>
          <View style={styles.logo}><Ionicons name="lock-closed-outline" size={30} color={COLORS.onPrimary} /></View>
          <Text style={styles.brand}>Forgot password</Text>
          <Text style={styles.tagline}>Reset it with a code sent to your email</Text>
        </View>

        <GlassCard style={styles.sheet} intensity={45} radius={30}>
          <View style={styles.sheetInner}>
            <View style={styles.handle} />
            <Text style={styles.title}>{isEmailStep ? 'Find your account' : 'Enter code & new password'}</Text>
            <Text style={styles.sub}>
              {isEmailStep
                ? 'Enter your registered email. We will send you a 6-digit code.'
                : `We sent a 6-digit code to ${cleanEmail}. It is valid for 10 minutes. Check Spam too.`}
            </Text>

            {isEmailStep ? (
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
                  returnKeyType="done"
                  onSubmitEditing={sendCode}
                />
              </View>
            ) : (
              <>
                <View style={styles.fieldGroup}>
                  <Text style={styles.label}>6-digit code</Text>
                  <TextInput
                    value={otp}
                    onChangeText={(v) => setOtp(v.replace(/\D/g, '').slice(0, 6))}
                    placeholder="------"
                    placeholderTextColor={COLORS.placeholder}
                    style={[styles.input, styles.otpInput]}
                    keyboardType="number-pad"
                    maxLength={6}
                    autoComplete="one-time-code"
                    textContentType="oneTimeCode"
                  />
                </View>
                <View style={styles.fieldGroup}>
                  <Text style={styles.label}>New password</Text>
                  <TextInput
                    value={password}
                    onChangeText={setPassword}
                    placeholder="At least 6 characters"
                    placeholderTextColor={COLORS.placeholder}
                    style={styles.input}
                    secureTextEntry
                    autoCapitalize="none"
                    autoComplete="new-password"
                    textContentType="newPassword"
                  />
                </View>
                <View style={styles.fieldGroup}>
                  <Text style={styles.label}>Confirm new password</Text>
                  <TextInput
                    value={confirm}
                    onChangeText={setConfirm}
                    placeholder="Type it again"
                    placeholderTextColor={COLORS.placeholder}
                    style={styles.input}
                    secureTextEntry
                    autoCapitalize="none"
                    autoComplete="new-password"
                    textContentType="newPassword"
                    returnKeyType="done"
                    onSubmitEditing={resetPassword}
                  />
                </View>
              </>
            )}

            <TouchableOpacity
              style={[styles.btn, loading && styles.disabled]}
              onPress={isEmailStep ? sendCode : resetPassword}
              disabled={loading}
              activeOpacity={0.85}
            >
              <Text style={styles.btnText}>
                {loading ? 'Please wait…' : isEmailStep ? 'Send code' : 'Reset password'}
              </Text>
              <View style={styles.btnArrow}>
                {loading
                  ? <ActivityIndicator color={COLORS.onPrimary} />
                  : <Ionicons name="arrow-forward" size={20} color={COLORS.text} />}
              </View>
            </TouchableOpacity>

            {!isEmailStep && (
              <TouchableOpacity onPress={sendCode} disabled={loading || cooldown > 0} style={styles.resend}>
                <Text style={[styles.resendText, (loading || cooldown > 0) && { opacity: 0.5 }]}>
                  {cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend code'}
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </GlassCard>
        <AdSlot placement="forgot" />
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
  brand: { color: COLORS.text, fontSize: 22, fontWeight: '700', letterSpacing: 0.5 },
  tagline: { color: COLORS.textSecondary, fontSize: 12, marginTop: 5 },
  sheet: { alignSelf: 'stretch' },
  sheetInner: { padding: 22 },
  handle: { alignSelf: 'center', width: 56, height: 4, borderRadius: 2, backgroundColor: COLORS.border, marginBottom: 20 },
  title: { color: COLORS.text, fontSize: 25, fontWeight: '700', marginBottom: 8 },
  sub: { color: COLORS.textSecondary, fontSize: 13, lineHeight: 20, marginBottom: 18 },
  fieldGroup: { marginBottom: 14 },
  label: { color: COLORS.text, fontSize: 12, fontWeight: '600', marginBottom: 7 },
  input: { color: COLORS.text, fontSize: 14, paddingHorizontal: 15, paddingVertical: 13, borderRadius: 13, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.cardStrong },
  otpInput: { fontSize: 22, fontWeight: '700', letterSpacing: 8, textAlign: 'center' },
  btn: { backgroundColor: COLORS.primary, borderRadius: 28, paddingVertical: 7, paddingLeft: 22, paddingRight: 7, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 5 },
  btnText: { color: COLORS.onPrimary, fontWeight: '700', fontSize: 15 },
  btnArrow: { width: 42, height: 42, borderRadius: 21, backgroundColor: COLORS.bg, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.6 },
  resend: { alignSelf: 'center', paddingVertical: 14 },
  resendText: { color: COLORS.text, fontSize: 14, fontWeight: '600' },
}));
