import React from 'react';
import { View } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as Sentry from '@sentry/react-native';
import { AuthProvider, useAuth } from '../src/context/AuthContext';
import AppLoader from '../src/components/AppLoader';
import { COLORS } from '../src/constants/config';

SplashScreen.preventAutoHideAsync().catch(() => {});

Sentry.init({
  dsn: 'https://240bfbcd405f75903e28b2e371d5e626@o4512424104427520.ingest.us.sentry.io/4512424122449920',
  enableNative: true,
  enableNativeCrashHandling: true,
  debug: __DEV__,
});


function LaunchGate() {
  const { loading } = useAuth();
  const [minDone, setMinDone] = React.useState(false);
  const [gone, setGone] = React.useState(false);
  React.useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
    const t = setTimeout(() => setMinDone(true), 1600);
    return () => clearTimeout(t);
  }, []);
  if (gone) return null;
  return <AppLoader visible={loading || !minDone} onHidden={() => setGone(true)} />;
}

function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <AuthProvider>
          <View style={{ flex: 1, backgroundColor: COLORS.bg }}>
          <StatusBar style="light" />
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: 'transparent' },
            }}
          >
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="detail/[id]" />
            <Stack.Screen name="travel" />
            <Stack.Screen name="favorites" />
            <Stack.Screen name="follow" />
            <Stack.Screen name="help" />
            <Stack.Screen name="profile-tools" />
            <Stack.Screen name="generation-history" />
            <Stack.Screen name="image-editor" />
            <Stack.Screen name="community" />
            <Stack.Screen name="hidden-side" />
            <Stack.Screen name="doors" />
            <Stack.Screen name="stories" options={{ presentation: "card" }} />
            <Stack.Screen name="login" options={{ presentation: 'modal' }} />
            <Stack.Screen name="forgot-password" options={{ presentation: 'modal' }} />
          </Stack>
          <LaunchGate />
          </View>
        </AuthProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

export default Sentry.wrap(RootLayout);
