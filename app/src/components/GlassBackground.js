import React from 'react';
import { View, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

function Blob({ size, color, style }) {
  return (
    <View style={[{ position: 'absolute', width: size, height: size, borderRadius: size / 2 }, style]}>
      <View style={{ flex: 1, borderRadius: size / 2, backgroundColor: color, opacity: 0.10 }} />
      <View style={{ position: 'absolute', top: size * 0.12, left: size * 0.12, right: size * 0.12, bottom: size * 0.12, borderRadius: size, backgroundColor: color, opacity: 0.12 }} />
      <View style={{ position: 'absolute', top: size * 0.28, left: size * 0.28, right: size * 0.28, bottom: size * 0.28, borderRadius: size, backgroundColor: color, opacity: 0.16 }} />
    </View>
  );
}

export default function GlassBackground() {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <LinearGradient colors={['#0A1020', '#16233F', '#0A1020']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <Blob size={460} color="#2F6BFF" style={{ top: -140, right: -160 }} />
      <Blob size={380} color="#6FA8FF" style={{ bottom: 40, left: -170 }} />
      <Blob size={300} color="#2F6BFF" style={{ bottom: -120, right: -100 }} />
    </View>
  );
}
