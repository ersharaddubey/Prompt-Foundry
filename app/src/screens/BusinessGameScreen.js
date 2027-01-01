import { themed } from '../utils/themed';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  BackHandler,
  Share,
  Platform,
  Animated,
  Easing,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { NavigationBar } from 'expo-navigation-bar';
import { WebView } from 'react-native-webview';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import AdBanner from '../components/AdBanner';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ScreenOrientation from 'expo-screen-orientation';
import * as SecureStore from 'expo-secure-store';
import { useAuth } from '../context/AuthContext';
import { COLORS } from '../constants/config';
import { BUSINESS_GAME_URL, BUSINESS_GAME_API_URL } from '../constants/businessGame';
import GAME_HTML from '../game/gameHtml';
import { getTeamRules } from '../constants/teamRules';
import { CHALLENGE_LANGUAGES, useChallengeLang } from '../utils/challengeLang';
import { loadGameTheme, themeCss } from '../constants/gameThemes';
import { recordMatchPlayed, claimDailyBonus, reportGroupActivity } from '../utils/doorProgress';
import { getCached, setCached } from '../utils/cache';
import { ScrollView } from 'react-native';
import { getAppConfig, subscribeAppConfig } from '../config/appConfig';

const AD = { appId: 'c7097c9d-160e-4926-9988-25e9e9338733', apiBase: 'https://api.crossindie.com', category: 'mobile_app', placement: 'game' };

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
// Game load hote hi (done) 100% dikhata hai.
function StartProgress({ serverReady, done }) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setSeconds((s) => s + 0.5), 500);
    return () => clearInterval(id);
  }, []);
  // Bar ke andar chalti hui chamak, taaki loading ruki hui na lage.
  const [trackWidth, setTrackWidth] = useState(0);
  const run = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(run, { toValue: 1, duration: 1100, easing: Easing.linear, useNativeDriver: true })
    );
    loop.start();
    return () => loop.stop();
  }, [run]);
  const shineX = run.interpolate({ inputRange: [0, 1], outputRange: [-80, trackWidth] });
  const estimate = Math.round(Math.min(90, (seconds / 60) * 90));
  const percent = done ? 100 : serverReady ? Math.max(95, estimate) : estimate;
  return (
    <View style={styles.progressWrap} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: percent }}>
      <View style={styles.progressTrack} onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)}>
        <LinearGradient
          colors={['#ff5f6d', '#ffc371', '#47e891', '#3ec6ff', '#a66bff']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={[styles.progressFill, { width: `${percent}%` }]}
        />
        <Animated.View style={[styles.progressShine, { transform: [{ translateX: shineX }] }]} />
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
  const { room, squad, freezeAd } = useLocalSearchParams();
  const inviteRoom = /^[A-F0-9]{6}$/i.test(room || '') ? String(room).toUpperCase() : '';
  const squadCode = String(squad || '').toUpperCase();
  const needFreezeAd = String(freezeAd || '') === '1';
  const insets = useSafeAreaInsets();
  const webRef = useRef(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [webKey, setWebKey] = useState(0);
  const [appConfig, setAppConfig] = useState(getAppConfig());
  useEffect(() => subscribeAppConfig(setAppConfig), []);

  const { user } = useAuth();
  const [focused, setFocused] = useState(true);
  const [zone, setZone] = useState(null);
  const [screen, setScreen] = useState({ inGame: false, turn: '', cash: '' });
  const wasInGame = useRef(false);
  const matchRecorded = useRef(false);
  const { lang, choose: chooseLang } = useChallengeLang();
  const rules = getTeamRules(lang);
  const [rulesAccepted, setRulesAccepted] = useState(() => !!getCached('businessGameRulesRead'));
  const [freezeAdDone, setFreezeAdDone] = useState(false);
  const acceptRules = () => {
    setCached('businessGameRulesRead', true);
    setRulesAccepted(true);
  };

  const onGameMessage = useCallback((event) => {
    try {
      const msg = JSON.parse(event.nativeEvent.data);
      if (msg.type === 'share') Share.share({ message: String(msg.text) }).catch(() => {});
      if (msg.type === 'zone') setZone(msg);
      if (msg.type === 'won') reportGroupActivity('win', String(msg.roomId));
      if (msg.type === 'screen') {
        const inGame = !!msg.inGame;
        setScreen({ inGame, turn: String(msg.turn || ''), cash: String(msg.cash || '') });
        // Match end: was in game, now lobby → record team Business Game progress (streak / milestones)
        if (wasInGame.current && !inGame && !matchRecorded.current) {
          matchRecorded.current = true;
          recordMatchPlayed().catch(() => {});
          claimDailyBonus().catch(() => {});
        }
        if (inGame) {
          wasInGame.current = true;
          matchRecorded.current = false;
        }
      }
    } catch (_) {
      /* not a game message */
    }
  }, []);
  const [gameToken, setGameToken] = useState(null);
  const [theme, setTheme] = useState(null);
  useEffect(() => { loadGameTheme().then(setTheme); }, []);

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
      + '<style>.auth-card,.top-user .text-button{display:none!important}footer{padding-bottom:80px!important}.in-app .app-shell{width:100%!important;max-width:none!important}</style>'
      + "<script>document.documentElement.classList.add('in-app')</script>"
      + themeCss(theme);
    return { html: GAME_HTML.replace('<head>', () => `<head>${boot}`), baseUrl: `${BUSINESS_GAME_URL}/` };
  }, [gameToken, inviteRoom, theme]);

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
    setScreen({ inGame: false, turn: '', cash: '' });
    setZone(null);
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

  const ready = !!gameToken && !loading;

  // Loading screen ko 100% dikhne ke liye thodi der rok kar hatao.
  const [splash, setSplash] = useState(true);
  useEffect(() => {
    if (!ready) {
      setSplash(true);
      return undefined;
    }
    const id = setTimeout(() => setSplash(false), 600);
    return () => clearTimeout(id);
  }, [ready]);
  const inGame = ready && screen.inGame && !!zone;

  const openMenu = () => {
    webRef.current?.injectJavaScript("document.querySelector('.header-menu-btn')?.click(); true;");
  };

  if (appConfig.features?.businessGame === false || appConfig.businessGame?.enabled === false) {
    return (
      <View style={[styles.screen, { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }]}>
        <Text style={{ color: COLORS.text, fontSize: 18, fontWeight: '700', textAlign: 'center' }}>{appConfig.businessGame?.copy?.disabledTitle || 'Business Game is temporarily unavailable'}</Text>
        <Text style={{ color: COLORS.muted, marginTop: 8, textAlign: 'center' }}>{appConfig.businessGame?.copy?.disabledMessage || 'Please check back later.'}</Text>
      </View>
    );
  }

  if (!rulesAccepted) {
    return (
      <View style={[styles.screen, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <View style={styles.rulesHeader}>
          <TouchableOpacity onPress={() => router.back()} hitSlop={12} style={styles.iconBtn}>
            <Ionicons name="chevron-back" size={22} color={COLORS.primary} />
          </TouchableOpacity>
          <Text style={styles.rulesTitle}>Business Game · Team Rules</Text>
          <View style={{ width: 36 }} />
        </View>
        <ScrollView contentContainerStyle={styles.rulesScroll} showsVerticalScrollIndicator={false}>
          <Text style={styles.rulesLead}>Read all the team and Business Game rules before starting. Your squad follows them.</Text>
          <View style={styles.langRow}>
            {CHALLENGE_LANGUAGES.map((l) => (
              <TouchableOpacity key={l.code} style={[styles.langChip, lang === l.code && styles.langChipOn]} onPress={() => chooseLang(l.code)}>
                <Text style={[styles.langChipText, lang === l.code && { color: COLORS.onPrimary }]}>{l.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
          {(rules || []).map((r, i) => (
            <Text key={i} style={styles.ruleLine}>{`${i + 1}. ${r}`}</Text>
          ))}
        </ScrollView>
        <TouchableOpacity style={styles.startBtn} onPress={acceptRules} activeOpacity={0.9}>
          <Ionicons name="checkmark-circle" size={20} color={COLORS.onPrimary} />
          <Text style={styles.startBtnText}>I’ve read the rules · Start Game</Text>
        </TouchableOpacity>
      </View>
    );
  }


  // Freeze / miss rule: group start pe ad, phir game load
  if (rulesAccepted && needFreezeAd && !freezeAdDone) {
    return (
      <View style={[styles.screen, { paddingTop: insets.top, paddingBottom: insets.bottom, justifyContent: 'center', paddingHorizontal: 20, gap: 12 }]}>
        <Text style={styles.rulesTitle}>Freeze / group start · Ad</Text>
        <Text style={styles.rulesLead}>
          {squadCode ? `Squad ${squadCode}: ` : ''}Freeze rule active. Business Game will start after you watch an ad.
        </Text>
        <View style={{ alignItems: 'center', minHeight: 120 }}>
          <AdBanner {...AD} format="card" closeable={false} visible />
        </View>
        <TouchableOpacity style={styles.startBtn} onPress={() => setFreezeAdDone(true)} activeOpacity={0.9}>
          <Ionicons name="play" size={20} color={COLORS.onPrimary} />
          <Text style={styles.startBtnText}>Ad dekha · Continue to game</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => router.back()} style={{ alignItems: 'center', padding: 8 }}>
          <Text style={{ color: COLORS.muted, fontWeight: '700' }}>Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={[styles.screen, { paddingLeft: insets.left, paddingRight: insets.right }]}>
      {focused && <StatusBar hidden />}
      {!user ? (
        <View style={styles.center}>
          <Text style={styles.errorTitle}>Log in to play the game</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={() => router.push({ pathname: '/login', params: { back: '1' } })}>
            <Text style={styles.retryText}>Login</Text>
          </TouchableOpacity>
        </View>
      ) : error ? (
        <View style={styles.center}>
          <Ionicons name="cloud-offline-outline" size={40} color={COLORS.muted} />
          <Text style={styles.errorTitle}>The game didn’t load</Text>
          <Text style={styles.errorSub}>{error}</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={reload}>
            <Text style={styles.retryText}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={styles.row}>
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
          {(!ready || splash) && (
            <View style={styles.loadingOverlay}>
              <StartProgress key={webKey} serverReady={!!gameToken} done={ready} />
              <View style={styles.adBar}>
                <AdBanner {...AD} format="mobile" closeable={false} visible={focused} />
              </View>
            </View>
          )}
          {ready && !splash && !screen.inGame && (
            <View style={styles.lobbyAdBar} pointerEvents="box-none">
              <Text style={styles.lobbyAdHint}>Table · max 4 members</Text>
              <AdBanner {...AD} format="mobile" closeable={false} visible={focused} refreshSeconds={40} />
            </View>
          )}
          {inGame && (
            // Board ke andar: upar turn aur cash, left 25% aur right 25% me ads. Game poori width par.
            <View
              pointerEvents="box-none"
              style={[styles.zone, { left: zone.x, top: zone.y, width: zone.w, height: zone.h }, !zone.open && styles.hidden]}
            >
              <Text style={styles.turnText} numberOfLines={1}>{screen.turn}</Text>
              <View style={styles.sideHead}>
                <Text style={styles.cashText} numberOfLines={1}>{screen.cash}</Text>
                <TouchableOpacity onPress={openMenu} hitSlop={8} style={styles.iconBtn} accessibilityLabel="Menu">
                  <Ionicons name="menu" size={26} color={COLORS.primary} />
                </TouchableOpacity>
              </View>
              {['left', 'right'].map((side) => (
                <View key={side} style={[styles.zoneAd, { [side]: 0 }, zone.menu && styles.hidden]}>
                  <AdBanner {...AD} admob={false} format="card" closeable={false} refreshSeconds={60} visible={focused && zone.open && !zone.menu} />
                </View>
              ))}
            </View>
          )}
        </View>
        </View>
      )}

      <View style={[styles.floating, inGame && { left: insets.left + zone.x + 4, top: zone.y + 4 }]}>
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

const styles = StyleSheet.create(themed({
  screen: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  floating: {
    position: 'absolute',
    top: 6,
    left: 6,
    zIndex: 3,
    flexDirection: 'row',
    gap: 4,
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
    ...StyleSheet.absoluteFill,
    zIndex: 2,
    backgroundColor: COLORS.bg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  row: {
    flex: 1,
    flexDirection: 'row',
  },
  zone: {
    position: 'absolute',
  },
  hidden: {
    display: 'none',
  },
  zoneAd: {
    position: 'absolute',
    top: 48,
    bottom: 4,
    width: '24%',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  sideHead: {
    position: 'absolute',
    top: 4,
    right: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 8,
  },
  turnText: {
    position: 'absolute',
    top: 14,
    left: 86,
    maxWidth: '35%',
    color: COLORS.text,
    fontWeight: '700',
    fontSize: 12,
  },
  cashText: {
    flexShrink: 1,
    color: COLORS.text,
    fontWeight: '700',
    fontSize: 14,
  },
  progressWrap: {
    width: '80%',
    maxWidth: 640,
    alignItems: 'center',
    gap: 10,
  },
  progressTrack: {
    alignSelf: 'stretch',
    height: 36,
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: COLORS.muted + '40',
  },
  progressFill: {
    height: '100%',
    borderRadius: 18,
  },
  progressShine: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    width: 80,
    backgroundColor: 'rgba(255,255,255,0.35)',
  },
  loadingText: {
    color: COLORS.muted,
    fontSize: 20,
    fontWeight: '700',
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
  rulesHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  rulesTitle: {
    color: COLORS.text,
    fontWeight: '900',
    fontSize: 16,
  },
  rulesScroll: {
    paddingHorizontal: 16,
    paddingBottom: 24,
    gap: 10,
  },
  rulesLead: {
    color: COLORS.muted,
    fontSize: 13,
    lineHeight: 20,
    marginBottom: 4,
  },
  langRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 8,
  },
  langChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: COLORS.cardStrong,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  langChipOn: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  langChipText: {
    color: COLORS.muted,
    fontWeight: '700',
    fontSize: 12,
  },
  ruleLine: {
    color: COLORS.text,
    fontSize: 13,
    lineHeight: 20,
  },
  startBtn: {
    marginHorizontal: 16,
    marginBottom: 12,
    backgroundColor: COLORS.primary,
    borderRadius: 14,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  startBtnText: {
    color: COLORS.onPrimary,
    fontWeight: '800',
    fontSize: 15,
  },
}));
