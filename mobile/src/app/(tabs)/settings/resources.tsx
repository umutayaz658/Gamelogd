import { useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { ChevronRight, ExternalLink, FileText, X } from 'lucide-react-native';

import { useBottomInset } from '@/context/BottomInsetContext';
import { strings } from '@/lib/strings';
import SettingsCategoryHeader from '@/components/settings/SettingsCategoryHeader';

const RESOURCES = [
  { key: 'about', label: strings.aboutGamelogd, content: strings.aboutContent },
  { key: 'tos', label: strings.tos, content: strings.tosContent },
  { key: 'privacy', label: strings.privacyPolicy, content: strings.privacyContent },
  { key: 'cookie', label: strings.cookiePolicy, content: strings.cookieContent },
  { key: 'blog', label: strings.blog, content: strings.blogContent },
];

// Port of settings/page.tsx's "Additional Resources" tab — 5 static info rows, each
// opening a simple title+text modal.
export default function SettingsResourcesScreen() {
  const bottomInset = useBottomInset();
  const [openResource, setOpenResource] = useState<{ label: string; content: string } | null>(null);

  return (
    <View className="flex-1 bg-zinc-950">
      <SettingsCategoryHeader label={strings.additionalResources} />
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ padding: 16, paddingTop: 0, paddingBottom: bottomInset + 16, gap: 8 }}
      >
        {RESOURCES.map((item) => (
          <Pressable
            key={item.key}
            onPress={() => setOpenResource(item)}
            className="flex-row items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950 p-4"
          >
            <Text className="font-medium text-white">{item.label}</Text>
            <View className="flex-row items-center gap-2">
              <ExternalLink size={16} color="#71717a" />
              <ChevronRight size={16} color="#71717a" />
            </View>
          </Pressable>
        ))}
      </ScrollView>

      <Modal visible={!!openResource} transparent animationType="fade" onRequestClose={() => setOpenResource(null)}>
        <Pressable
          className="flex-1 items-center justify-center bg-black/75 p-4"
          onPress={() => setOpenResource(null)}
        >
          <View className="max-h-[70%] w-full max-w-lg rounded-2xl border border-zinc-800 bg-zinc-900 p-6">
            <View className="mb-4 flex-row items-center justify-between gap-3">
              <View className="flex-1 flex-row items-center gap-2">
                <FileText size={18} color="#10b981" />
                <Text className="flex-1 text-lg font-bold text-white">{openResource?.label}</Text>
              </View>
              <Pressable onPress={() => setOpenResource(null)} hitSlop={8}>
                <X size={20} color="#a1a1aa" />
              </Pressable>
            </View>
            <ScrollView>
              <Text className="text-sm leading-relaxed text-zinc-300">{openResource?.content}</Text>
            </ScrollView>
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}
