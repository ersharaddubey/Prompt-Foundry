import React from 'react';
import { View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as Sentry from '@sentry/react-native';
import { AuthProvider } from '../src/context/AuthContext';
import { COLORS } from '../src/constants/config';
import GlassBackground from '../src/components/GlassBackground';

Sentry.init({
  dsn: 'https://240bfbcd405f75903e28b2e371d5e626@o4512424104427520.ingest.us.sentry.io/4512424122449920',
  enableNative: true,
  enableNativeCrashHandling: true,
  debug: __DEV__,
});


function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <AuthProvider>
          <View style={{ flex: 1, backgroundColor: COLORS.bg }}>
          <GlassBackground />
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
            <Stack.Screen name="profile-tools" />
            <Stack.Screen name="generation-history" />
            <Stack.Screen name="image-editor" />
            <Stack.Screen name="prompt-library" />
            <Stack.Screen name="community" />
            <Stack.Screen name="stories" options={{ presentation: "card" }} />
            <Stack.Screen name="moodboards" />
            <Stack.Screen name="login" options={{ presentation: 'modal' }} />
          </Stack>
          </View>
        </AuthProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

export default Sentry.wrap(RootLayout);
