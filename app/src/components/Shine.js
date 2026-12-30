import React, { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated } from 'react-native';

// A light streak that sweeps across a card every few seconds
export default function Shine() {
  const x = useRef(new Animated.Value(-160)).current;
  useEffect(() => {
    let loop;
    AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (reduce) return;
      loop = Animated.loop(Animated.sequence([
        Animated.delay(2200),
        Animated.timing(x, { toValue: 500, duration: 1100, useNativeDriver: true }),
        Animated.timing(x, { toValue: -160, duration: 0, useNativeDriver: true }),
      ]));
      loop.start();
    });
    return () => loop?.stop();
  }, []);
  return (
    <Animated.View
      pointerEvents="none"
      style={{ position: 'absolute', left: 0, top: -40, bottom: -40, width: 60, backgroundColor: 'rgba(255,255,255,0.12)', transform: [{ translateX: x }, { rotate: '18deg' }] }}
    />
  );
}
