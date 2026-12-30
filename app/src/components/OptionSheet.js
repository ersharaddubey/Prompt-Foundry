import { themed } from '../utils/themed';
import React from 'react';
import { Modal, View, Text, TouchableOpacity, ScrollView, StyleSheet, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS } from '../constants/config';

// Bottom sheet for choosing from any number of options (Android alerts allow only 3 buttons).
export default function OptionSheet({ visible, title, options, onClose }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
      <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <Text style={styles.title}>{title}</Text>
        <ScrollView style={{ maxHeight: 360 }}>
          {options.map((option) => (
            <TouchableOpacity key={option.key} style={styles.row} accessibilityRole="button"
              onPress={() => { onClose(); option.onPress(); }}>
              <Text style={styles.rowText}>{option.label}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
        <TouchableOpacity style={styles.row} onPress={onClose} accessibilityRole="button">
          <Text style={styles.cancel}>Cancel</Text>
        </TouchableOpacity>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create(themed({
  backdrop: { flex: 1, backgroundColor: '#0006' },
  sheet: { backgroundColor: COLORS.card, borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingTop: 16, paddingHorizontal: 16 },
  title: { color: COLORS.text, fontSize: 16, fontWeight: '800', marginBottom: 8 },
  row: { minHeight: 48, justifyContent: 'center', borderTopWidth: 1, borderTopColor: COLORS.border },
  rowText: { color: COLORS.text, fontSize: 15 },
  cancel: { color: COLORS.muted, fontSize: 15, fontWeight: '700', textAlign: 'center' },
}));
