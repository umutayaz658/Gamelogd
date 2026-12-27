import { FlatList, Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Bell, ChevronRight, EyeOff, FileText, Globe, HelpCircle, LucideIcon, Monitor, Shield, User, UserX } from 'lucide-react-native';

import { useBottomInset } from '@/context/BottomInsetContext';
import { strings } from '@/lib/strings';

interface SettingsCategory {
  key: string;
  label: string;
  Icon: LucideIcon;
}

// Port of frontend/src/app/settings/page.tsx's `categories` array + its mobile-view
// drill-down list (Faz 7 Grup A). Web's category list/content split is ONE route toggled
// by a `tab` query param (`isMobile && !hasTabParam` shows the list, `hasTabParam` shows
// the content with its own back header) — here each category is a real, separately
// pushed route instead (settings/account.tsx etc.), so Expo Router's own back gesture
// does what web's `goBackToCategoryList` does, and each category screen renders its own
// matching "ChevronLeft + label" header the same way web's content column does (see each
// category file) rather than this index screen needing any drill-down state of its own.
const CATEGORIES: SettingsCategory[] = [
  { key: 'account', label: strings.myAccount, Icon: User },
  { key: 'connected', label: strings.connectedAccounts, Icon: Monitor },
  { key: 'privacy', label: strings.privacySafety, Icon: Shield },
  { key: 'blocked', label: strings.blockedUsersTitle, Icon: UserX },
  { key: 'content', label: strings.contentPreferences, Icon: EyeOff },
  { key: 'notifications', label: strings.notifications, Icon: Bell },
  { key: 'display', label: strings.displayLanguages, Icon: Globe },
  { key: 'resources', label: strings.additionalResources, Icon: FileText },
  { key: 'help', label: strings.helpCenter, Icon: HelpCircle },
];

export default function SettingsIndexScreen() {
  const bottomInset = useBottomInset();

  const header = <Text className="mb-6 text-3xl font-bold text-white">{strings.settings}</Text>;

  return (
    <FlatList
      className="bg-zinc-950"
      contentContainerStyle={{ padding: 16, paddingBottom: bottomInset + 16 }}
      data={CATEGORIES}
      keyExtractor={(item) => item.key}
      ListHeaderComponent={header}
      ItemSeparatorComponent={() => <View className="h-2" />}
      renderItem={({ item }) => {
        // Web's `activeTab` state defaults to 'account' (`searchParams.get('tab') ||
        // 'account'`) even on the untouched category list, before anything's been
        // tapped — so the "My Account" row renders pre-highlighted there (emerald left
        // border, white text/icon) while every other row is plain. Not a real selection
        // state, just what web's own default happens to render — matched here as-is.
        const active = item.key === 'account';
        return (
          <Pressable
            onPress={() => router.push(`/settings/${item.key}` as never)}
            className={`flex-row items-center gap-3 rounded-xl px-4 py-3 ${
              active ? 'border-l-4 border-emerald-500 bg-zinc-800' : 'active:bg-zinc-900'
            }`}
          >
            <item.Icon size={20} color={active ? '#10b981' : '#a1a1aa'} />
            <Text className={`flex-1 font-medium ${active ? 'text-white' : 'text-zinc-400'}`}>{item.label}</Text>
            <ChevronRight size={16} color="#52525b" />
          </Pressable>
        );
      }}
    />
  );
}
