import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Image, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { COLORS } from '../constants/config';

// Full-screen launch loader: pulsing silver logo, orbiting ring and a sweeping progress bar.
export default function AppLoader({ visible, onHidden }) {
  const spin = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(0)).current;
  const sweep = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const loops = [
      Animated.loop(Animated.timing(spin, { toValue: 1, duration: 2600, easing: Easing.linear, useNativeDriver: true })),
      Animated.loop(Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 1100, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 1100, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ])),
      Animated.loop(Animated.timing(sweep, { toValue: 1, duration: 1500, easing: Easing.inOut(Easing.cubic), useNativeDriver: true })),
    ];
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [spin, pulse, sweep]);

  useEffect(() => {
    if (!visible) Animated.timing(fade, { toValue: 0, duration: 380, useNativeDriver: true }).start(() => onHidden && onHidden());
  }, [visible, fade, onHidden]);

  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const scale = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1.04] });
  const glow = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.25, 0.7] });
  const barX = sweep.interpolate({ inputRange: [0, 1], outputRange: [-90, 190] });

  return (
    <Animated.View pointerEvents={visible ? 'auto' : 'none'} style={[styles.root, { opacity: fade }]}>
      <LinearGradient colors={['#1B2128', COLORS.bg, '#07090B']} style={StyleSheet.absoluteFill} />
      <View style={styles.center}>
        <Animated.View style={[styles.ring, { transform: [{ rotate }] }]}>
          <View style={styles.ringDot} />
        </Animated.View>
        <Animated.View style={[styles.halo, { opacity: glow }]} />
        <Animated.Image source={require('../../assets/logo.png')} style={[styles.logo, { transform: [{ scale }] }]} resizeMode="contain" />
      </View>
      <Text style={styles.title}>Prompt Foundry</Text>
      <View style={styles.track}>
        <Animated.View style={[styles.bar, { transform: [{ translateX: barX }] }]}>
          <LinearGradient colors={['transparent', COLORS.primary, 'transparent']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
        </Animated.View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFillObject, zIndex: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.bg },
  center: { width: 190, height: 190, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', width: 180, height: 180, borderRadius: 90, borderWidth: 1.5, borderColor: 'rgba(201,206,212,0.18)' },
  ringDot: { position: 'absolute', top: -5, left: 85, width: 10, height: 10, borderRadius: 5, backgroundColor: COLORS.primary },
  halo: { position: 'absolute', width: 130, height: 130, borderRadius: 65, backgroundColor: 'rgba(201,206,212,0.10)' },
  logo: { width: 112, height: 112 },
  title: { marginTop: 30, color: COLORS.text, fontSize: 22, fontWeight: '700', letterSpacing: 1.5 },
  track: { marginTop: 22, width: 100, height: 3, borderRadius: 2, overflow: 'hidden', backgroundColor: 'rgba(201,206,212,0.12)' },
  bar: { width: 90, height: 3 },
});
