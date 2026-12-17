import React, { useEffect, useState } from 'react';
import { CrossIndieBanner } from '@crossindie/react-native';
import { useAuth } from '../context/AuthContext';
import { adFreeMsLeft } from '../utils/adFree';

export default function AdBanner(props) {
  const { user } = useAuth();
  const [, tick] = useState(0);
  const left = adFreeMsLeft(user);
  // Bring the banner back when the ad-free time runs out.
  useEffect(() => {
    if (!left) return undefined;
    const t = setTimeout(() => tick((n) => n + 1), Math.min(left, 3600000) + 500);
    return () => clearTimeout(t);
  });
  return left ? null : <CrossIndieBanner {...props} />;
}
