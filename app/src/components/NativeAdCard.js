import { themed } from '../utils/themed';
import React, { useEffect, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { NativeAd, NativeAdView, NativeAsset, NativeAssetType, NativeMediaView } from 'react-native-google-mobile-ads';

export default function NativeAdCard({ unitId, onNoAd }) {
  const [ad, setAd] = useState(null);

  useEffect(() => {
    let alive = true;
    let loaded = null;
    NativeAd.createForAdRequest(unitId).then((result) => {
      if (!alive) return result.destroy();
      loaded = result;
      setAd(result);
    }).catch(() => alive && onNoAd());
    return () => { alive = false; loaded?.destroy(); };
  }, [unitId]);

  if (!ad) return null;
  return (
    <NativeAdView nativeAd={ad} style={s.card}>
      <Text style={s.badge}>Ad</Text>
      <View style={s.row}>
        {ad.icon && (
          <NativeAsset assetType={NativeAssetType.ICON}>
            <Image source={{ uri: ad.icon.url }} style={s.icon} />
          </NativeAsset>
        )}
        <NativeAsset assetType={NativeAssetType.HEADLINE}>
          <Text style={s.title} numberOfLines={2}>{ad.headline}</Text>
        </NativeAsset>
      </View>
      <NativeMediaView style={s.media} />
      <NativeAsset assetType={NativeAssetType.BODY}>
        <Text style={s.body} numberOfLines={2}>{ad.body}</Text>
      </NativeAsset>
      <NativeAsset assetType={NativeAssetType.CALL_TO_ACTION}>
        <Text style={s.button}>{ad.callToAction}</Text>
      </NativeAsset>
    </NativeAdView>
  );
}

const s = StyleSheet.create(themed({
  card: { width: '100%', maxWidth: 320, alignSelf: 'center', padding: 12, borderRadius: 14, backgroundColor: '#171C21', gap: 8 },
  badge: { alignSelf: 'flex-start', color: '#0E1114', backgroundColor: '#C9CED4', fontSize: 11, fontWeight: '700', paddingHorizontal: 6, borderRadius: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  icon: { width: 40, height: 40, borderRadius: 8 },
  title: { flex: 1, color: '#fff', fontWeight: '700' },
  media: { width: '100%', height: 160 },
  body: { color: '#C9CED4', fontSize: 13 },
  button: { color: '#0E1114', backgroundColor: '#C9CED4', textAlign: 'center', fontWeight: '700', paddingVertical: 9, borderRadius: 8 },
}));
