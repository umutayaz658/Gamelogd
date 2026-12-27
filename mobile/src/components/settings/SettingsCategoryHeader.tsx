import { Pressable, Text } from 'react-native';
import { router } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';

interface SettingsCategoryHeaderProps {
  label: string;
}

// Port of settings/page.tsx's `goBackToCategoryList` button — on web this is simulated
// drill-down (one route, a `tab` query param toggles list vs content, this button just
// clears it), here each category is a real separate route so router.back() does the
// same thing via Expo Router's own stack. ChevronLeft + the category's own label (not
// "Back") is web's actual button here — a different, lighter design than the
// ArrowLeft-in-a-circle treatment status/review/news detail screens use, which is a
// different web source component, not this one; not reused on purpose.
//
// Doubles as the page's own title now — each category used to ALSO render its own
// separate "My Account"-style h2 right below this, repeating the exact same label a
// user had just read a moment earlier. Styled big/bold/white (not the original small
// zinc-400 "back link" look) so it can stand in for that title directly; category
// screens no longer render one of their own.
export default function SettingsCategoryHeader({ label }: SettingsCategoryHeaderProps) {
  return (
    <Pressable onPress={() => router.back()} className="mb-6 flex-row items-center gap-2 px-4 pt-6">
      <ChevronLeft size={24} color="#ffffff" />
      <Text className="text-2xl font-bold text-white">{label}</Text>
    </Pressable>
  );
}
