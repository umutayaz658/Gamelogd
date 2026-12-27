import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { ChevronDown } from 'lucide-react-native';

import api from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { useBottomInset } from '@/context/BottomInsetContext';
import { strings } from '@/lib/strings';
import SettingsCategoryHeader from '@/components/settings/SettingsCategoryHeader';
import SelectPickerModal from '@/components/ui/SelectPickerModal';
import FontSizeSlider, { FontSize } from '@/components/ui/FontSizeSlider';

const LANGUAGE_OPTIONS = [
  { value: 'English', label: 'English' },
  { value: 'Turkish', label: 'Türkçe' },
  { value: 'Spanish', label: 'Español' },
  { value: 'French', label: 'Français' },
  { value: 'German', label: 'Deutsch' },
];

// Port of settings/page.tsx's "Display & Languages" tab. No accent-color control —
// web has no UI for it either (dead code there, already confirmed in Faz 7's research).
//
// Both controls below only save to `settings` for now; neither actually retranslates
// or resizes anything yet (see strings.ts's own note — wiring that up for real means
// converting ~102 files off the static `strings` import, which the user explicitly
// deferred to after Faz 7 rather than folding into this group). Building the controls
// now means that work, whenever it happens, needs no second settings migration — a
// user's choice made today is already honored the moment it ships.
export default function SettingsDisplayScreen() {
  const { user, updateUser } = useAuth();
  const bottomInset = useBottomInset();
  const [languagePickerOpen, setLanguagePickerOpen] = useState(false);

  const [language, setLanguage] = useState(user?.settings?.language ?? 'English');
  const [fontSize, setFontSize] = useState<FontSize>((user?.settings?.fontSize as FontSize) ?? 'Medium');

  if (!user) return null;

  const saveDisplaySetting = async (key: 'language' | 'fontSize', value: string) => {
    const updatedSettings = { ...user.settings, [key]: value };
    try {
      await api.patch('/users/me/', { settings: updatedSettings });
      updateUser({ ...user, settings: updatedSettings });
    } catch {
      // Best effort, matches web's own handleDisplaySettingsChange — local state above
      // already reflects the tap either way, so there's nothing to visually revert.
    }
  };

  const selectedLanguage = LANGUAGE_OPTIONS.find((o) => o.value === language);

  return (
    <View className="flex-1 bg-zinc-950">
      <SettingsCategoryHeader label={strings.displayLanguages} />
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ padding: 16, paddingTop: 0, paddingBottom: bottomInset + 16, gap: 32 }}
      >
        <View className="gap-3">
          <Text className="text-sm font-bold uppercase tracking-wider text-zinc-400">{strings.language}</Text>
          <Pressable
            onPress={() => setLanguagePickerOpen(true)}
            className="flex-row items-center justify-between rounded-lg border border-zinc-800 bg-zinc-950 px-4 py-3"
          >
            <Text className="font-semibold text-zinc-200">{selectedLanguage?.label ?? language}</Text>
            <ChevronDown size={16} color="#71717a" />
          </Pressable>
        </View>

        <View className="gap-3">
          <View className="flex-row items-center justify-between">
            <Text className="text-sm font-bold uppercase tracking-wider text-zinc-400">{strings.fontSize}</Text>
            <Text className="text-sm font-bold text-emerald-400">
              {fontSize === 'Small' ? strings.fontSizeSmall : fontSize === 'Large' ? strings.fontSizeLarge : strings.fontSizeMedium}
            </Text>
          </View>
          <FontSizeSlider
            value={fontSize}
            onChange={(next) => {
              setFontSize(next);
              saveDisplaySetting('fontSize', next);
            }}
          />
          <View className="flex-row justify-between px-1">
            <Text className="text-xs font-medium text-zinc-500">{strings.fontSizeSmall}</Text>
            <Text className="text-xs font-medium text-zinc-500">{strings.fontSizeMedium}</Text>
            <Text className="text-xs font-medium text-zinc-500">{strings.fontSizeLarge}</Text>
          </View>
        </View>
      </ScrollView>

      <SelectPickerModal
        visible={languagePickerOpen}
        onClose={() => setLanguagePickerOpen(false)}
        title={strings.selectLanguage}
        options={LANGUAGE_OPTIONS}
        value={language}
        onSelect={(value) => {
          setLanguage(value);
          setLanguagePickerOpen(false);
          saveDisplaySetting('language', value);
        }}
      />
    </View>
  );
}
