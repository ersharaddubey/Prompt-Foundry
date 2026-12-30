import React, { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import { THEME } from '../constants/appThemes';

const SPOTS = [{ left: -110, top: -40 }, { right: -130, top: 260 }, { left: -60, bottom: -90 }];

// Slowly drifting colour glows behind every screen
export default function ThemeBackdrop({ children }) {
  const drift = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!THEME.glow.length) return undefined;
    let loop;
    AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (reduce) return;
      const to = (toValue) => Animated.timing(drift, { toValue, duration: 7000, easing: Easing.inOut(Easing.sin), useNativeDriver: true });
      loop = Animated.loop(Animated.sequence([to(1), to(0)]));
      loop.start();
    });
    return () => loop?.stop();
  }, []);

  if (!THEME.glow.length) return children;
  const move = drift.interpolate({ inputRange: [0, 1], outputRange: [0, 60] });

  return (
    <View style={{ flex: 1, backgroundColor: THEME.colors.bg, overflow: 'hidden' }}>
      {THEME.glow.map((color, i) => (
        <Animated.View
          key={i}
          pointerEvents="none"
          style={[styles.spot, SPOTS[i], { transform: [{ translateX: i === 1 ? Animated.multiply(move, -1) : move }, { translateY: move }] }]}
        >
          <Svg width="100%" height="100%">
            <Defs>
              <RadialGradient id={`glow${i}`} cx="50%" cy="50%" r="50%">
                <Stop offset="0" stopColor={color} stopOpacity="0.85" />
                <Stop offset="1" stopColor={color} stopOpacity="0" />
              </RadialGradient>
            </Defs>
            <Circle cx="50%" cy="50%" r="50%" fill={`url(#glow${i})`} />
          </Svg>
        </Animated.View>
      ))}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({ spot: { position: 'absolute', width: 340, height: 340 } });
