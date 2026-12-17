import React from 'react';
import { View, TouchableOpacity, ScrollView, StyleSheet } from 'react-native';
import { Text } from '../i18n/components';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { COLORS } from '../constants/config';

const SECTIONS = [
  ["Hamari kahani", "Accha idea hona aur use AI image mein badalna do alag baatein hain. Aksar samajh nahi aata ki prompt mein kya likhein. Prompt Foundry isi liye hai: tayyar prompts dekhiye, apna banaiye, image generate kijiye aur community ke saath share kijiye."],
  ["Explore", "Home par tayyar prompts dekhiye. Kisi prompt ko kholkar “Use prompt → Generate” dabaiye. Pasand aaye to Favorites mein save kijiye."],
  ["Generate", "Prompt likhiye, chaahein to reference photo aur style chuniye, phir apna pasandida AI generator (jaise Gemini, ChatGPT Images ya Grok) use kijiye. Us generator par aapka login aur uski limit lagti hai. Image ko phone mein save ya share kar sakte hain."],
  ["History aur Gallery", "History mein generator se laayi gayi images aur purane prompts milte hain. Gallery mein Image Editor se save ki gayi images rehti hain."],
  ["Image Editor", "Photo chuniye, edit ka option select kijiye aur result Gallery mein save kijiye."],
  ["Community aur Stories", "Apni images post kijiye, dusron ki posts dekhiye aur save kijiye. Story 24 ghante tak apne followers ya chune hue logon ko dikhaiye. Galat post ko report kar sakte hain."],
  ["Follow", "Profile → Followers ya Following → Find mein Profile ID se logon ko dhoondhiye."],
  ["Blue Tick Challenge", "100 doors hain. Har door ka task poora kijiye. Saare 100 poore karne par blue tick milta hai."],
  ["Hidden Side", "Ek mazedaar creative identity, jiska level roz check-in karne se badhta hai. Ye sirf manoranjan hai, koi scientific test nahi."],
  ["Credits aur ads", "Profile → Credits & Usage se apna refer link bhejiye. Dost us link se app install karke pehla account banaye to aapko 24 ghante bina ads milte hain. Ye abhi sirf Android par hai."],
  ["Kaise shuru karein", "1. Email se account banaiye.\n2. Explore se koi prompt chuniye ya apna likhiye.\n3. Generate mein image banaiye.\n4. Save kijiye aur Community mein share kijiye."],
  ["Madad chahiye?", "Profile → Help & FAQ mein email aur WhatsApp support hai."],
];

export default function AboutScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, paddingTop: insets.top }}>
      <View style={s.top}>
        <TouchableOpacity onPress={() => router.back()} hitSlop={12} accessibilityLabel="Back">
          <Ionicons name="arrow-back" size={24} color={COLORS.text} />
        </TouchableOpacity>
        <Text style={s.title}>About Prompt Foundry</Text>
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 24 }}>
        {SECTIONS.map(([head, body]) => (
          <View key={head} style={s.card}>
            <Text style={s.head}>{head}</Text>
            <Text style={s.body}>{body}</Text>
          </View>
        ))}
        <Text style={s.version}>Version {Constants.expoConfig?.version}</Text>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  title: { fontSize: 18, fontWeight: '700', color: COLORS.text },
  card: { backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border, borderRadius: 12, padding: 14, marginBottom: 10 },
  head: { color: COLORS.text, fontSize: 15, fontWeight: '700', marginBottom: 6 },
  body: { color: COLORS.textSecondary, fontSize: 14, lineHeight: 21 },
  version: { color: COLORS.muted, textAlign: 'center', marginTop: 8 },
});
