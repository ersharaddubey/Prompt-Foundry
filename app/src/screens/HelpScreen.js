import { themed } from '../utils/themed';
import React from 'react';
import { View, Text, TouchableOpacity, ScrollView, Linking, Alert, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../constants/config';
import AdSlot from '../components/AdSlot';

const EMAIL = 'Ersharaddubey@gmail.com';
const PHONE = '+91 89220 96699';
const CONTACTS = [
  { icon: 'mail-outline', label: 'Email us', value: EMAIL, url: `mailto:${EMAIL}?subject=${encodeURIComponent('Prompt Foundry support')}` },
  { icon: 'logo-whatsapp', label: 'Chat on WhatsApp', value: PHONE, url: `https://wa.me/918922096699?text=${encodeURIComponent('Hi, I need help with Prompt Foundry.')}` },
];
const FAQS = [
  ['How do I create an image?', 'Open the Generate tab, write your prompt, choose a ratio and start. You can also pick a prompt from Explore.'],
  ['Why can’t I generate right now?', 'Images are made on the generator you choose. Check that you are signed in there and within its limits.'],
  ['How do I follow people?', 'Go to Profile, tap Followers or Following, open the All users tab. You can also search by Profile ID.'],
  ['How do I report a post?', 'Use the report option on a Community post. Reported posts are reviewed by our team.'],
  ['What should I include when I contact support?', 'Your Profile ID, your phone model, what you were doing and a screenshot of the problem. Never share your password.'],
];

export default function HelpScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const open = (c) => Linking.openURL(c.url).catch(() => Alert.alert(c.label, `Please contact us at ${c.value}`));

  return (
    <View style={{ flex: 1, paddingTop: insets.top }}>
      <View style={s.top}>
        <TouchableOpacity onPress={() => router.back()} hitSlop={12} accessibilityLabel="Back">
          <Ionicons name="arrow-back" size={24} color={COLORS.text} />
        </TouchableOpacity>
        <Text style={s.title}>Help & Support</Text>
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 24 }}>
        <Text style={s.intro}>Facing a problem or have a suggestion? We are happy to help. Contact us and we will reply as soon as we can.</Text>
        {CONTACTS.map((c) => (
          <TouchableOpacity key={c.label} style={s.card} onPress={() => open(c)}>
            <Ionicons name={c.icon} size={24} color={COLORS.primary} />
            <View style={{ flex: 1 }}>
              <Text style={s.name}>{c.label}</Text>
              <Text style={s.body} selectable>{c.value}</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={COLORS.muted} />
          </TouchableOpacity>
        ))}
        <Text style={s.head}>Common questions</Text>
        {FAQS.map(([q, a]) => (
          <View key={q} style={s.faq}>
            <Text style={s.name}>{q}</Text>
            <Text style={s.body}>{a}</Text>
          </View>
        ))}
        <AdSlot placement="help" />
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create(themed({
  top: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  title: { fontSize: 18, fontWeight: '700', color: COLORS.text },
  intro: { color: COLORS.textSecondary, lineHeight: 21, marginBottom: 14 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border, borderRadius: 12, padding: 14, marginBottom: 10 },
  head: { fontSize: 15, fontWeight: '700', color: COLORS.text, marginTop: 14, marginBottom: 10 },
  faq: { backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border, borderRadius: 12, padding: 14, marginBottom: 8 },
  name: { color: COLORS.text, fontWeight: '600' },
  body: { color: COLORS.muted, fontSize: 13, lineHeight: 19, marginTop: 4 },
}));
