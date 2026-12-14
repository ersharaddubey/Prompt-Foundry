import React from 'react';
import { View, StyleSheet } from 'react-native';
import { COLORS } from '../constants/config';

export default function GlassBackground() {
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: COLORS.bg }]} />;
}
