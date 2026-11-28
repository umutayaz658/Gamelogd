import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { X } from 'lucide-react-native';
import { mutate } from 'swr';

import { usePostModal } from '@/context/PostModalContext';
import { strings } from '@/lib/strings';
import PostComposerForm from '@/components/composer/PostComposerForm';

// Port of frontend/src/components/PostModal.tsx — the standalone "new post" modal opened
// from the tab bar's FAB (Faz 3 Grup E step 20). Web prepends the new post into its
// single in-memory FeedContext; mobile has no such shared store (each screen fetches its
// own SWR key), so a successful post instead revalidates every already-fetched feed/
// profile-posts key by prefix — same outcome (the new post shows up wherever it belongs
// without a manual refresh), simpler plumbing (Faz 3 decision 12's same reasoning,
// applied to post creation instead of reply/quote counts).
export default function PostModal() {
  const { isOpen, closePostModal } = usePostModal();

  if (!isOpen) return null;

  const handlePostCreated = () => {
    mutate((key: unknown) => typeof key === 'string' && (key.startsWith('/feed/') || key.startsWith('/posts/')));
    closePostModal();
  };

  return (
    <Modal visible={isOpen} animationType="slide" presentationStyle="fullScreen" onRequestClose={closePostModal}>
      <View className="flex-1 bg-black">
        <View className="flex-row items-center justify-between border-b border-zinc-800 px-4 py-3">
          <Pressable onPress={closePostModal} className="rounded-full p-2">
            <X size={20} color="#a1a1aa" />
          </Pressable>
          <Text className="font-bold text-white">{strings.post}</Text>
          <View className="w-9" />
        </View>

        <ScrollView className="flex-1" contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
          <PostComposerForm onSuccess={handlePostCreated} />
        </ScrollView>
      </View>
    </Modal>
  );
}
