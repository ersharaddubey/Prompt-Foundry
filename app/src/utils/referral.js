import { Platform } from 'react-native';
import * as Application from 'expo-application';
import * as SecureStore from 'expo-secure-store';
import { SHORT_BASE } from '../constants/config';

// Set once any account has been used on this install; survives logout, cleared by uninstall.
const USED_KEY = 'pf_install_used';

export const markInstallUsed = () => SecureStore.setItemAsync(USED_KEY, '1').catch(() => {});

export const PLAY_URL = 'https://play.google.com/store/apps/details?id=com.promptfoundry.app';

export const referralLink = (code) => (code ? `${SHORT_BASE}/r/${code}` : PLAY_URL);

// Code carried through the Play Store link install (Android only), for the first account only.
export async function installReferralCode() {
  if (Platform.OS !== 'android') return '';
  try {
    if (await SecureStore.getItemAsync(USED_KEY)) return '';
    const raw = await Application.getInstallReferrerAsync();
    return /(?:^|&)ref=([a-z0-9_.]{3,24})(?:&|$)/i.exec(raw || '')?.[1] || '';
  } catch (_) {
    return '';
  }
}
