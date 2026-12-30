import { themed } from '../utils/themed';
import React from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { COLORS } from '../constants/config';
import AdSlot from '../components/AdSlot';

const SECTIONS = [
  ["Our story", "Having a good idea and turning it into an AI image are two different things. It is often hard to know what to write in a prompt. That is why Prompt Foundry exists: browse ready prompts, write your own, generate images and share them with the community."],
  ["Explore", "Browse ready prompts on Home. Open one and tap “Use prompt → Generate”. Save the ones you like to Favorites."],
  ["Generate", "Write a prompt, optionally pick a reference photo and style, then use your preferred AI generator (such as Gemini, ChatGPT Images or Grok). That generator's login and limits apply. You can save or share the image on your phone."],
  ["History and Gallery", "History holds images brought back from generators and your past prompts. Gallery keeps images saved from the Image Editor."],
  ["Image Editor", "Choose a photo, pick an edit and save the result to your Gallery."],
  ["Community and Stories", "Post your images, view and save other people's posts. Show a Story for 24 hours to your followers or selected people. You can report inappropriate posts."],
  ["Follow", "Go to Profile → Followers or Following → Find and search people by Profile ID."],
  ["Blue Tick Challenge", "There are 100 doors. Finish the task behind each one. Complete all 100 to get the blue tick."],
  ["Hidden Side", "A fun creative identity whose level grows with daily check-ins. It is for entertainment only, not a scientific test."],
  ["Credits and ads", "Share your referral link from Profile → Credits & Usage. When a friend installs from it and creates the first account, you get 24 ad-free hours. Android only for now."],
  ["How to start", "1. Create an account with your email.\n2. Pick a prompt from Explore or write your own.\n3. Create the image in Generate.\n4. Save it and share it in the Community."],
  ["Need help?", "Email and WhatsApp support are in Profile → Help & FAQ."],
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
        <AdSlot placement="about" />
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create(themed({
  top: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  title: { fontSize: 18, fontWeight: '700', color: COLORS.text },
  card: { backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border, borderRadius: 12, padding: 14, marginBottom: 10 },
  head: { color: COLORS.text, fontSize: 15, fontWeight: '700', marginBottom: 6 },
  body: { color: COLORS.textSecondary, fontSize: 14, lineHeight: 21 },
  version: { color: COLORS.muted, textAlign: 'center', marginTop: 8 },
}));
