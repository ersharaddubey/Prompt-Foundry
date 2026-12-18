import { StyleSheet } from 'react-native';
import { COLORS, GLASS } from './config';

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.bg },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 16 },
  title: { flex: 1, color: COLORS.text, fontSize: 22, fontWeight: '700' },
  count: { color: COLORS.muted, fontSize: 15 },
  track: { height: 8, marginHorizontal: 16, borderRadius: 4, backgroundColor: COLORS.cardStrong, overflow: 'hidden' },
  fill: { height: 8, backgroundColor: COLORS.primary },
  rulesToggle: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, paddingBottom: 6 },
  rules: { ...GLASS, margin: 6, padding: 14, gap: 8 },
  rule: { color: COLORS.textSecondary, fontSize: 16, lineHeight: 24 },
  hint: { color: COLORS.textSecondary, fontSize: 16, paddingHorizontal: 16, paddingVertical: 8 },
  door: { ...GLASS, width: '30.3%', margin: '1.5%', aspectRatio: 0.75, borderTopLeftRadius: 40, borderTopRightRadius: 40, alignItems: 'center', justifyContent: 'center', gap: 6 },
  today: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  locked: { opacity: 0.4 },
  day: { color: COLORS.text, fontSize: 20, fontWeight: '700' },
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.6)' },
  sheet: { ...GLASS, flexGrow: 0, maxHeight: '90%' },
  challenge: { color: COLORS.text, fontSize: 24, fontWeight: '700' },
  help: { color: COLORS.textSecondary, fontSize: 17, lineHeight: 25 },
  choice: { borderWidth: 2, borderColor: COLORS.primary, borderRadius: 14, padding: 16, alignItems: 'center' },
  choiceText: { color: COLORS.text, fontSize: 20, fontWeight: '700' },
  input: { borderWidth: 2, borderColor: COLORS.primary, borderRadius: 14, padding: 14, minHeight: 90, color: COLORS.text, fontSize: 18, textAlignVertical: 'top' },
  button: { backgroundColor: COLORS.primary, borderRadius: 14, padding: 18, alignItems: 'center' },
  buttonText: { color: COLORS.onPrimary, fontWeight: '700', fontSize: 19 },
  close: { color: COLORS.textSecondary, textAlign: 'center', padding: 12, fontSize: 16 },
});

export { styles };
