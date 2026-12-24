import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  BackHandler,
  Platform,
} from 'react-native';
import { WebView } from 'react-native-webview';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ScreenOrientation from 'expo-screen-orientation';
import { COLORS } from '../constants/config';
import { BUSINESS_GAME_URL } from '../constants/businessGame';
import GAME_HTML from '../game/gameHtml';

/**
 * Business Game = Prompt Foundry UI bundled inside the APK; API + multiplayer server se.
 * Landscape while this screen is focused; portrait restored on leave.
 */
export default function BusinessGameScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const webRef = useRef(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [webKey, setWebKey] = useState(0);

  // baseUrl server ka origin hai, taaki API, socket aur login storage waise hi chalein.
  const source = useMemo(() => ({ html: GAME_HTML, baseUrl: `${BUSINESS_GAME_URL}/` }), []);

  // Landscape only while Business Game is open (APK / device).
  useFocusEffect(
    useCallback(() => {
      (async () => {
        try {
          await ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE);
        } catch (_) {
          /* web / simulator may not support lock */
        }
      })();
      return () => {
        ScreenOrientation.unlockAsync().catch(() => {});
        ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
      };
    }, [])
  );

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      router.back();
      return true;
    });
    return () => sub.remove();
  }, [router]);

  const reload = () => {
    setError(null);
    setLoading(true);
    setWebKey((k) => k + 1);
  };

  // Keep every navigation inside the in-app WebView (never open Chrome / external browser).
  const onShouldStartLoadWithRequest = useCallback((req) => {
    const url = req?.url || '';
    if (!url || url === 'about:blank') return true;
    if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('about:')) {
      return true;
    }
    return false;
  }, []);

  return (
    <View style={[styles.screen, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} hitSlop={12} style={styles.iconBtn}>
          <Ionicons name="chevron-back" size={22} color={COLORS.primary} />
        </TouchableOpacity>
        <Text style={styles.title}>Business Game</Text>
        <TouchableOpacity onPress={reload} hitSlop={12} style={styles.iconBtn} accessibilityLabel="Reload game">
          <Ionicons name="refresh" size={20} color={COLORS.primary} />
        </TouchableOpacity>
      </View>

      {error ? (
        <View style={styles.center}>
          <Ionicons name="cloud-offline-outline" size={40} color={COLORS.muted} />
          <Text style={styles.errorTitle}>Game load nahi hua</Text>
          <Text style={styles.errorSub}>{error}</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={reload}>
            <Text style={styles.retryText}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={styles.webWrap}>
          {loading && (
            <View style={styles.loadingOverlay}>
              <ActivityIndicator size="large" color={COLORS.primary} />
              <Text style={styles.loadingText}>Prompt Foundry loading…</Text>
            </View>
          )}
          <WebView
            key={webKey}
            ref={webRef}
            source={source}
            style={styles.web}
            onLoadStart={() => setLoading(true)}
            onLoadEnd={() => setLoading(false)}
            onError={(e) => {
              setLoading(false);
              setError(e?.nativeEvent?.description || 'Network error');
            }}
            onHttpError={(e) => {
              const code = e?.nativeEvent?.statusCode;
              if (code >= 400) {
                setLoading(false);
                setError(`HTTP ${code}`);
              }
            }}
            onShouldStartLoadWithRequest={onShouldStartLoadWithRequest}
            setSupportMultipleWindows={false}
            onOpenWindow={(syntheticEvent) => {
              const target = syntheticEvent?.nativeEvent?.targetUrl;
              if (target && webRef.current) {
                webRef.current.injectJavaScript(
                  `window.location.href = ${JSON.stringify(target)}; true;`
                );
              }
            }}
            allowsBackForwardNavigationGestures
            startInLoadingState
            javaScriptEnabled
            domStorageEnabled
            sharedCookiesEnabled
            thirdPartyCookiesEnabled
            mediaPlaybackRequiresUserAction={false}
            allowsInlineMediaPlayback
            originWhitelist={['*']}
            mixedContentMode="always"
            allowsFullscreenVideo
            scalesPageToFit={Platform.OS === 'android'}
            setBuiltInZoomControls={false}
            setDisplayZoomControls={false}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  iconBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: '700',
  },
  webWrap: {
    flex: 1,
    position: 'relative',
  },
  web: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 2,
    backgroundColor: COLORS.bg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  loadingText: {
    color: COLORS.muted,
    fontSize: 14,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 10,
  },
  errorTitle: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: '600',
  },
  errorSub: {
    color: COLORS.muted,
    fontSize: 13,
    textAlign: 'center',
  },
  retryBtn: {
    marginTop: 8,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 12,
  },
  retryText: {
    color: COLORS.onPrimary,
    fontWeight: '700',
  },
});
