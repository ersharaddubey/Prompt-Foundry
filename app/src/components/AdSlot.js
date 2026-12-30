import React from 'react';
import AdBanner from './AdBanner';

// Screen ka ek banner. Kaunsa network (ya band) admin panel tay karta hai.
export default function AdSlot({ placement, format = 'card' }) {
  return (
    <AdBanner placement={placement} wrapStyle={{ alignItems: 'center', paddingVertical: 16 }} appId="c7097c9d-160e-4926-9988-25e9e9338733" apiBase="https://api.crossindie.com" category="mobile_app" format={format} visible />
  );
}
