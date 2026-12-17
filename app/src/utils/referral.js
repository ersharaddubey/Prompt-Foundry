import { Platform } from 'react-native';
import * as Application from 'expo-application';

export const PLAY_URL = 'https://play.google.com/store/apps/details?id=com.promptfoundry.app';

export const referralLink = (code) =>
  code ? `${PLAY_URL}&referrer=${encodeURIComponent(`ref=${code}`)}` : PLAY_URL;

// Code carried through the Play Store install (Android only).
export async function installReferralCode() {
  if (Platform.OS !== 'android') return '';
  try {
    const raw = await Application.getInstallReferrerAsync();
    return /(?:^|&)ref=([a-z0-9_.]{3,24})(?:&|$)/i.exec(raw || '')?.[1] || '';
  } catch (_) {
    return '';
  }
}

export async function deviceId() {
  try {
    return Platform.OS === 'android' ? Application.getAndroidId() : await Application.getIosIdForVendorAsync();
  } catch (_) {
    return '';
  }
}
