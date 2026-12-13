import React from 'react';
import { View, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

function Blob({ size, color, style, strength = 1 }) {
  return (
    <View style={[{ position: 'absolute', width: size, height: size, borderRadius: size / 2 }, style]}>
      <View style={{ flex: 1, borderRadius: size / 2, backgroundColor: color, opacity: 0.07 * strength }} />
      <View style={{ position: 'absolute', top: size * 0.15, left: size * 0.15, right: size * 0.15, bottom: size * 0.15, borderRadius: size, backgroundColor: color, opacity: 0.09 * strength }} />
      <View style={{ position: 'absolute', top: size * 0.3, left: size * 0.3, right: size * 0.3, bottom: size * 0.3, borderRadius: size, backgroundColor: color, opacity: 0.11 * strength }} />
    </View>
  );
}

export default function GlassBackground() {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <LinearGradient
        colors={['#080C11', '#0F1720', '#1C2A37', '#34485B', '#4F667B']}
        locations={[0, 0.25, 0.55, 0.8, 1]}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <Blob size={420} color="#14B8A6" style={{ top: -130, right: -150 }} strength={0.9} />
      <Blob size={360} color="#D6E4EC" style={{ bottom: -90, left: -120 }} strength={1.2} />
    </View>
  );
}
