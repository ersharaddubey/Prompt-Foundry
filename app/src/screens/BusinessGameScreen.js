import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  BackHandler,
  Share,
  Platform,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { NavigationBar } from 'expo-navigation-bar';
import { WebView } from 'react-native-webview';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import AdBanner from '../components/AdBanner';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ScreenOrientation from 'expo-screen-orientation';
import * as SecureStore from 'expo-secure-store';
import { useAuth } from '../context/AuthContext';
import { COLORS } from '../constants/config';
import { BUSINESS_GAME_URL, BUSINESS_GAME_API_URL } from '../constants/businessGame';
import GAME_HTML from '../game/gameHtml';

const AD = { appId: 'c7097c9d-160e-4926-9988-25e9e9338733', apiBase: 'https://api.crossindie.com', category: 'mobile_app' };

// The free server sleeps when idle, so the first requests can fail while it wakes up.
async function fetchRetry(url, opts) {
  for (let i = 0; ; i++) {
    try {
      const res = await fetch(url, opts);
      if (![502, 503, 504].includes(res.status) || i >= 5) return res;
    } catch (e) {
      if (i >= 5) throw e;
    }
    await new Promise((r) => setTimeout(r, 3000 * (i + 1)));
  }
}

// Server asli progress nahi bhejta, isliye ye ~60s ke andaaze se bharta hai aur 95% par rukta hai.
function StartProgress({ serverReady }) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setSeconds((s) => s + 0.5), 500);
    return () => clearInterval(id);
  }, []);
  const estimate = Math.round(Math.min(90, (seconds / 60) * 90));
  const percent = serverReady ? Math.max(95, estimate) : estimate;
  return (
    <View style={styles.progressWrap} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: percent }}>
      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: `${percent}%` }]} />
      </View>
      <Text style={styles.loadingText}>{percent}%</Text>
    </View>
  );
}

/**
 * Business Game = Prompt Foundry UI bundled inside the APK; API + multiplayer server se.
 * Landscape while this screen is focused; portrait restored on leave.
 */
export default function BusinessGameScreen() {
  const router = useRouter();
  const { room } = useLocalSearchParams();
  const inviteRoom = /^[A-F0-9]{6}$/i.test(room || '') ? room.toUpperCase() : '';
  const insets = useSafeAreaInsets();
  const webRef = useRef(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [webKey, setWebKey] = useState(0);

  const { user } = useAuth();
  const [focused, setFocused] = useState(true);
  const [atBottom, setAtBottom] = useState(false);

  const onGameMessage = useCallback((event) => {
    try {
      const msg = JSON.parse(event.nativeEvent.data);
      if (msg.type === 'share') Share.share({ message: String(msg.text) }).catch(() => {});
      if (msg.type === 'bottom-ad') setAtBottom(!!msg.on);
    } catch (_) {
      /* not a game message */
    }
  }, []);
  const [gameToken, setGameToken] = useState(null);

  // Single login: exchange the app's login for a game session.
  useEffect(() => {
    if (!user?._id) return undefined;
    let cancelled = false;
    setGameToken(null);
    setError(null);
    (async () => {
      try {
        const res = await fetchRetry(`${BUSINESS_GAME_API_URL}/auth/app-login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: await SecureStore.getItemAsync('token') }),
        });
        const data = await res.json();
        if (!res.ok || !data.token) throw new Error(data.message || `HTTP ${res.status}`);
        if (!cancelled) setGameToken(data.token);
      } catch (e) {
        if (!cancelled) setError(e.message || 'Network error');
      }
    })();
    return () => { cancelled = true; };
  }, [user?._id, webKey]);

  // baseUrl server ka origin hai, taaki API aur socket waise hi chalein.
  // Session is written before the game starts; its own login form stays hidden.
  const source = useMemo(() => {
    const boot = `<script>localStorage.setItem('ce-token',${JSON.stringify(gameToken)});window.__INVITE_ROOM=${JSON.stringify(inviteRoom)}</script>`
      + '<style>.auth-card,.top-user .text-button{display:none!important}footer{padding-bottom:80px!important}</style>'
      // Ad sirf tab, jab user scroll karke sabse neeche pahunche.
      + "<script>(function(){var last=false;addEventListener('scroll',function(){var d=document.documentElement;"
      + "var on=scrollY>20&&innerHeight+scrollY>=d.scrollHeight-60;if(on!==last){last=on;"
      + "window.ReactNativeWebView.postMessage(JSON.stringify({type:'bottom-ad',on:on}))}},{passive:true})})()</script>";
    return { html: GAME_HTML.replace('<head>', () => `<head>${boot}`), baseUrl: `${BUSINESS_GAME_URL}/` };
  }, [gameToken, inviteRoom]);

  // Landscape only while Business Game is open (APK / device).
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      // Game ke time Android ke neeche/side wale buttons chhupao (swipe se wapas aate hain).
      if (Platform.OS === 'android') NavigationBar.setHidden(true);
      (async () => {
        try {
          await ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE);
        } catch (_) {
          /* web / simulator may not support lock */
        }
      })();
      return () => {
        setFocused(false);
        if (Platform.OS === 'android') NavigationBar.setHidden(false);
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
    setAtBottom(false);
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
    <View style={[styles.screen, { paddingLeft: insets.left, paddingRight: insets.right }]}>
      {focused && <StatusBar hidden />}
      {!user ? (
        <View style={styles.center}>
          <Text style={styles.errorTitle}>Game khelne ke liye login karein</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={() => router.push({ pathname: '/login', params: { back: '1' } })}>
            <Text style={styles.retryText}>Login</Text>
          </TouchableOpacity>
        </View>
      ) : error ? (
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
          {!!gameToken && (
          <WebView
            key={webKey}
            ref={webRef}
            source={source}
            onMessage={onGameMessage}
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
          )}
          {(!gameToken || loading) && (
            <View style={styles.loadingOverlay}>
              <Text style={styles.loadingText}>
                {gameToken ? 'Prompt Foundry loading…' : 'Server start ho raha hai, pehli baar 1 minute tak lag sakta hai…'}
              </Text>
              <StartProgress key={webKey} serverReady={!!gameToken} />
              <AdBanner {...AD} format="rectangle" closeable={false} visible={focused} />
            </View>
          )}
          {!!gameToken && !loading && atBottom && (
            <View style={styles.adBar} pointerEvents="box-none">
              <AdBanner {...AD} format="mobile" closeable={false} refreshSeconds={60} visible={focused} />
            </View>
          )}
        </View>
      )}

      <View style={styles.floating}>
        <TouchableOpacity onPress={() => router.back()} hitSlop={8} style={styles.iconBtn} accessibilityLabel="Back">
          <Ionicons name="chevron-back" size={22} color={COLORS.primary} />
        </TouchableOpacity>
        <TouchableOpacity onPress={reload} hitSlop={8} style={styles.iconBtn} accessibilityLabel="Reload game">
          <Ionicons name="refresh" size={20} color={COLORS.primary} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  floating: {
    position: 'absolute',
    top: 6,
    left: 6,
    zIndex: 3,
    gap: 8,
  },
  iconBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  webWrap: {
    flex: 1,
    position: 'relative',
  },
  web: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  adBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 2,
    backgroundColor: COLORS.bg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  progressWrap: {
    width: '60%',
    maxWidth: 320,
    alignItems: 'center',
    gap: 6,
  },
  progressTrack: {
    alignSelf: 'stretch',
    height: 10,
    borderRadius: 5,
    overflow: 'hidden',
    backgroundColor: COLORS.muted + '40',
  },
  progressFill: {
    height: '100%',
    backgroundColor: COLORS.primary,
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
