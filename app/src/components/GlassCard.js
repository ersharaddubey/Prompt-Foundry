import React from 'react';
import { View } from 'react-native';
import { COLORS } from '../constants/config';

export default function GlassCard({ children, style, radius = 20 }) {
  return (
    <View style={[
      {
        borderRadius: radius,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: COLORS.border,
        backgroundColor: COLORS.card,
        shadowColor: '#000000',
        shadowOpacity: 0.045,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 4 },
        elevation: 2,
      },
      style,
    ]}>
      {children}
    </View>
  );
}
