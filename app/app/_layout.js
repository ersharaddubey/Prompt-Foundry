import React from 'react';
import { AppState, View } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';
import { Stack, useRouter } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as Sentry from '@sentry/react-native';
import { AuthProvider, useAuth } from '../src/context/AuthContext';
import { hydrateCache } from '../src/utils/cache';
import { prefetchAll } from '../src/utils/prefetch';
import { useReconnect } from '../src/utils/network';
import ThemeBackdrop from '../src/components/ThemeBackdrop';
import { COLORS } from '../src/constants/config';
import { useFullScreenAds } from '../src/utils/fullScreenAds';
import { registerForPush, routeForNotification } from '../src/utils/pushNotifications';
import { getAppConfig, loadAppConfig, subscribeAppConfig } from '../src/config/appConfig';

SplashScreen.preventAutoHideAsync().catch(() => {});

Sentry.init({
  dsn: 'https://240bfbcd405f75903e28b2e371d5e626@o4512424104427520.ingest.us.sentry.io/4512424122449920',
  enableNative: true,
  enableNativeCrashHandling: true,
  debug: __DEV__,
});


// Session aur saved data padhte hi app khul jata hai, koi forced loader nahi.
function AppGate({ children }) {
  const { loading, user } = useAuth();
  const [cacheReady, setCacheReady] = React.useState(false);
  const ready = !loading && cacheReady;

  React.useEffect(() => {
    loadAppConfig();
    hydrateCache().finally(() => setCacheReady(true));
  }, []);

  React.useEffect(() => {
    if (!ready) return undefined;
    SplashScreen.hideAsync().catch(() => {});
    prefetchAll(user?._id);
    const sub = AppState.addEventListener('change', (state) => state === 'active' && prefetchAll(user?._id));
    return () => sub.remove();
  }, [ready, user?._id]);

  useReconnect(() => { if (ready) prefetchAll(user?._id, { force: true }); });

  // Login hone par push token server ko do.
  React.useEffect(() => {
    if (ready && user?._id) registerForPush();
  }, [ready, user?._id]);

  // Notification par tap -> sahi screen khulti hai (app band tha tab bhi).
  const router = useRouter();
  const lastHandled = React.useRef(null);
  React.useEffect(() => {
    if (!ready) return undefined;
    const open = (response) => {
      const id = response?.notification?.request?.identifier;
      if (id && lastHandled.current === id) return;
      const route = routeForNotification(response);
      if (!route) return;
      lastHandled.current = id;
      router.push(route);
    };
    Notifications.getLastNotificationResponseAsync().then((r) => r && open(r)).catch(() => {});
    const sub = Notifications.addNotificationResponseReceivedListener(open);
    return () => sub.remove();
  }, [ready]);

  return ready ? children : null;
}

// Login/cache ready hone ke baad hi full-screen ads.
function FullScreenAds() {
  useFullScreenAds();
  return null;
}

function RootLayout() {
  const [appConfig, setAppConfig] = React.useState(getAppConfig());
  React.useEffect(() => subscribeAppConfig(setAppConfig), []);
  const appBackground = appConfig.theme?.background || COLORS.bg;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <AuthProvider>
          <AppGate>
          <View style={{ flex: 1, backgroundColor: appBackground }}>
          <StatusBar style="light" />
          <FullScreenAds />
          <Stack
            screenLayout={({ children }) => <ThemeBackdrop>{children}</ThemeBackdrop>}
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: appBackground },
            }}
          >
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="detail/[id]" />
            <Stack.Screen name="favorites" />
            <Stack.Screen name="follow" />
            <Stack.Screen name="help" />
            <Stack.Screen name="about" />
            <Stack.Screen name="profile-tools" />
            <Stack.Screen name="generation-history" />
            <Stack.Screen name="image-editor" />
            <Stack.Screen name="community" />
            <Stack.Screen name="themes" />
            <Stack.Screen name="rewards" />
            <Stack.Screen name="hidden-side" />
            <Stack.Screen name="business-game" />
            <Stack.Screen name="squad-call" />
            <Stack.Screen name="stories" options={{ presentation: "card" }} />
            <Stack.Screen name="login" options={{ presentation: 'modal' }} />
            <Stack.Screen name="forgot-password" options={{ presentation: 'modal' }} />
          </Stack>
          </View>
          </AppGate>
        </AuthProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

export default Sentry.wrap(RootLayout);
