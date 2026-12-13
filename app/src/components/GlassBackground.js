import React from 'react';
import { View, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

function Blob({ size, color, style, strength = 1 }) {
  return (
    <View style={[{ position: 'absolute', width: size, height: size, borderRadius: size / 2 }, style]}>
      <View style={{ flex: 1, borderRadius: size / 2, backgroundColor: color, opacity: 0.08 * strength }} />
      <View style={{ position: 'absolute', top: size * 0.15, left: size * 0.15, right: size * 0.15, bottom: size * 0.15, borderRadius: size, backgroundColor: color, opacity: 0.10 * strength }} />
      <View style={{ position: 'absolute', top: size * 0.3, left: size * 0.3, right: size * 0.3, bottom: size * 0.3, borderRadius: size, backgroundColor: color, opacity: 0.12 * strength }} />
    </View>
  );
}

export default function GlassBackground() {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {/* top: deep navy  ->  bottom: lighter steel blue (like the FitPulse screens) */}
      <LinearGradient
        colors={['#070C1A', '#0F1B38', '#22396A', '#3F639F', '#5C82BC']}
        locations={[0, 0.25, 0.55, 0.8, 1]}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <Blob size={420} color="#2F6BFF" style={{ top: -120, right: -150 }} strength={1} />
      <Blob size={360} color="#BBD4FF" style={{ bottom: -90, left: -120 }} strength={1.3} />
    </View>
  );
}
