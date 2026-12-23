import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../constants/config';

/**
 * Team Hub → Business Game (City Empire) entry card.
 */
export default function BusinessGameMenuCard({ onPress }) {
  return (
    <TouchableOpacity style={styles.businessCard} onPress={onPress} activeOpacity={0.9}>
      <View style={styles.businessIconWrap}>
        <Ionicons name="business" size={22} color={COLORS.onPrimary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.businessTitle}>Business Game</Text>
        <Text style={styles.businessSub}>
          City Empire · property & business board · play with squad
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={COLORS.muted} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  businessCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 14,
    marginBottom: 4,
  },
  businessIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  businessTitle: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: '700',
  },
  businessSub: {
    color: COLORS.muted,
    fontSize: 12,
    marginTop: 2,
  },
});
