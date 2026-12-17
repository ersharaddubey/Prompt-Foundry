import React from 'react';
import { View } from 'react-native';
import { Text } from '../i18n/components';
import { Image } from 'expo-image';
import { COLORS } from '../constants/config';
import { parseAvatar } from '../constants/avatars';

// Cartoon avatar ("cartoon:fox"), an older uploaded photo (URL), or the first letter of the name.
export default function Avatar({ avatar, name = 'U', size = 40, style }) {
  const base = { width: size, height: size, borderRadius: size / 2, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' };
  const cartoon = parseAvatar(avatar);
  if (cartoon) {
    return <View style={[base, { backgroundColor: cartoon.bg }, style]}><Text style={{ fontSize: size * 0.56 }}>{cartoon.emoji}</Text></View>;
  }
  if (typeof avatar === 'string' && /^https?:\/\//i.test(avatar)) {
    return <View style={[base, style]}><Image source={{ uri: avatar }} style={{ width: size, height: size }} /></View>;
  }
  return (
    <View style={[base, { backgroundColor: COLORS.primary }, style]}>
      <Text style={{ color: COLORS.onPrimary, fontWeight: '800', fontSize: size * 0.42 }}>{(name || 'U').charAt(0).toUpperCase()}</Text>
    </View>
  );
}
