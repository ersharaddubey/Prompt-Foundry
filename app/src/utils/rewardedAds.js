import { AdEventType, RewardedAd, RewardedAdEventType, RewardedInterstitialAd, TestIds } from 'react-native-google-mobile-ads';
import api from '../api/client';
import { loadConfig, startAdMob } from '../components/AdBanner';
import { AD_UNITS } from '../constants/adUnits';

// Ad dikhao aur reward lo. null = ad poora nahi dekha.
export async function watchForReward(type, userId, format = 'rewarded') {
  const config = await loadConfig();
  if (!(await startAdMob())) throw new Error('Ad abhi available nahi hai');
  const [Ad, testId] = format === 'rewarded' ? [RewardedAd, TestIds.REWARDED] : [RewardedInterstitialAd, TestIds.REWARDED_INTERSTITIAL];
  const before = (await api.get('/rewards')).data.used?.[type] || 0;
  const ad = Ad.createForAdRequest(__DEV__ || config.admobTest !== false ? testId : AD_UNITS[format], {
    serverSideVerificationOptions: { userId: String(userId), customData: type },
  });
  const earned = await new Promise((resolve, reject) => {
    let done = false;
    ad.addAdEventListener(RewardedAdEventType.LOADED, () => ad.show().catch(reject));
    ad.addAdEventListener(RewardedAdEventType.EARNED_REWARD, () => { done = true; });
    ad.addAdEventListener(AdEventType.CLOSED, () => resolve(done));
    ad.addAdEventListener(AdEventType.ERROR, () => reject(new Error('Ad load nahi hua, thodi der baad try karo')));
    ad.load();
  });
  if (!earned) return null;
  if (!config.rewardSsv) return (await api.post('/rewards/claim', { type })).data;
  // Google ka callback aane ka intezaar.
  for (let i = 0; i < 6; i += 1) {
    await new Promise((r) => setTimeout(r, 2500));
    const { data } = await api.get('/rewards');
    if ((data.used?.[type] || 0) > before) return data;
  }
  throw new Error('Reward verify ho raha hai, thodi der me dobara dekho');
}
