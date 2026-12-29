import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import api from '../api/client';

const TOKEN_KEY = 'pf_push_token';

// App khula ho tab bhi notification banner dikhao.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

// Permission maangta hai, Expo push token leta hai aur server ko bhejta hai.
// Kabhi throw nahi karta: notification na mile to bhi app normal chalna chahiye.
export async function registerForPush() {
  try {
    if (!Device.isDevice) return null; // emulator par push token nahi milta

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'default',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
      });
    }

    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') {
      ({ status } = await Notifications.requestPermissionsAsync());
    }
    if (status !== 'granted') return null;

    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    const { data: token } = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
    if (!token) return null;

    await api.post('/user/push-token', { token, platform: Platform.OS });
    await SecureStore.setItemAsync(TOKEN_KEY, token).catch(() => {});
    return token;
  } catch (e) {
    console.log('Push register failed:', e?.message);
    return null;
  }
}

// Logout par is phone se token hata do (token wala request logout se PEHLE bhejna hai).
export async function unregisterPush() {
  try {
    const token = await SecureStore.getItemAsync(TOKEN_KEY);
    if (!token) return;
    await api.delete('/user/push-token', { data: { token } });
    await SecureStore.deleteItemAsync(TOKEN_KEY);
  } catch (e) {}
}

// Notification ke data.screen se app ka route.
const ROUTES = {
  follow: '/follow',
  community: '/community',
  'team-hub': '/team-hub',
  doors: '/doors',
  'daily-game': '/daily-game',
  broadcast: '/notifications',
};

export function routeForScreen(screen) {
  return ROUTES[screen] || null;
}

export function routeForNotification(response) {
  return routeForScreen(response?.notification?.request?.content?.data?.screen);
}
