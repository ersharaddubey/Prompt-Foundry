import React from 'react';
import { View } from 'react-native';
import AdBanner from './AdBanner';

// Screen ke content ke aakhir mein ek banner.
export default function AdSlot() {
  return (
    <View style={{ alignItems: 'center', paddingVertical: 16 }}>
      <AdBanner appId="c7097c9d-160e-4926-9988-25e9e9338733" apiBase="https://api.crossindie.com" category="mobile_app" format="card" visible />
    </View>
  );
}
