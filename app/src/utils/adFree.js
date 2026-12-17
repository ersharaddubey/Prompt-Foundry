import * as SecureStore from 'expo-secure-store';

export const adFreeMsLeft = (user) => Math.max(0, new Date(user?.adFreeUntil || 0).getTime() - Date.now());

// Reads the stored session so non-React code (interstitials) can check too.
export async function isAdFree() {
  try {
    return adFreeMsLeft(JSON.parse(await SecureStore.getItemAsync('user'))) > 0;
  } catch (_) {
    return false;
  }
}
