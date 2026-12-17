import {
  isAvailable,
  loadInterstitial,
  DEFAULT_AD_ID,
} from 'appaloo/src';
import { isAdFree } from './adFree';

export async function showInterstitial() {
  try {
    // success: true so features gated behind an ad (Doors) still open.
    if (await isAdFree()) return { success: true, reason: 'ad_free' };

    if (!isAvailable()) {
      console.warn('[Appaloo] Native SDK is not available.');
      return { success: false, reason: 'module_not_found' };
    }

    const result = await loadInterstitial(DEFAULT_AD_ID);

    console.log('[Appaloo] Interstitial result:', result);

    return result;
  } catch (error) {
    console.warn('[Appaloo] Interstitial error:', error);
    return {
      success: false,
      reason: 'javascript_error',
      message: error?.message,
    };
  }
}
