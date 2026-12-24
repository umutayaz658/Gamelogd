import { useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Check, Plus, Upload, X } from 'lucide-react-native';

import api from '@/lib/api';
import { useToast } from '@/context/ToastContext';
import { strings } from '@/lib/strings';
import { ComposerMediaItem, MAX_MEDIA_ITEMS } from '@/lib/hooks/usePostComposer';
import PostMediaGrid from '@/components/feed/PostMediaGrid';
import type { Post } from '@/types';

interface DevlogComposerModalProps {
  visible: boolean;
  projectId: number;
  projectTitle: string;
  onClose: () => void;
  onPosted: (post: Post) => void;
}

// Port of frontend/src/components/modals/CreateDevlogModal.tsx's functionality (title +
// details + media, always posted under the project's own identity) — not its unique
// desktop-oriented two-column gallery layout, which the Faz 6 plan deliberately replaced
// with this app's standard fullScreen-modal chrome (PostModal.tsx's header/footer shape)
// plus the Faz 3 media-picker pieces (ComposerMediaItem/PostMediaGrid) already shared by
// every other composer surface. usePostComposer's own submit() isn't reused here — it has
// no notion of title/project_parent/author_identity, and extending it for this one caller
// would ripple into every other composer. No poll/mention/GIF/emoji — web's own modal has
// none of those either.
export default function DevlogComposerModal({ visible, projectId, projectTitle, onClose, onPosted }: DevlogComposerModalProps) {
  const toast = useToast();
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [mediaItems, setMediaItems] = useState<ComposerMediaItem[]>([]);
  const [isPosting, setIsPosting] = useState(false);

  const [prevVisible, setPrevVisible] = useState(visible);
  if (visible !== prevVisible) {
    setPrevVisible(visible);
    if (!visible) {
      setTitle('');
      setContent('');
      setMediaItems([]);
    }
  }

  const mediaLimitReached = mediaItems.length >= MAX_MEDIA_ITEMS;

  const pickMedia = async () => {
    if (mediaLimitReached) return;
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      toast.error(strings.mediaLibraryPermissionRequired);
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images', 'videos'],
      allowsMultipleSelection: true,
      selectionLimit: MAX_MEDIA_ITEMS - mediaItems.length,
      quality: 0.9,
    });
    if (result.canceled) return;

    const picked: ComposerMediaItem[] = result.assets.map((asset, i) => {
      const kind: 'image' | 'video' = asset.type === 'video' ? 'video' : 'image';
      return {
        uri: asset.uri,
        name: asset.fileName || `devlog-media-${Date.now()}-${i}.${kind === 'video' ? 'mp4' : 'jpg'}`,
        mimeType: asset.mimeType || (kind === 'video' ? 'video/mp4' : 'image/jpeg'),
        kind,
      };
    });
    setMediaItems((prev) => [...prev, ...picked].slice(0, MAX_MEDIA_ITEMS));
  };

  const removeMedia = (index: number) => {
    setMediaItems((prev) => prev.filter((_, i) => i !== index));
  };

  const canSubmit = !isPosting && title.trim().length > 0 && content.trim().length > 0;

  const handleSubmit = async () => {
    if (!canSubmit) return;
    setIsPosting(true);
    try {
      const formData = new FormData();
      formData.append('project_parent', String(projectId));
      formData.append('title', title);
      formData.append('content', content);
      formData.append('author_identity', 'project');
      mediaItems.forEach((item) => {
        formData.append('uploaded_media', { uri: item.uri, name: item.name, type: item.mimeType } as unknown as Blob);
      });

      const { data } = await api.post<Post>('/posts/', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      onPosted(data);
    } catch {
      toast.error(strings.failedToPostDevlog);
    } finally {
      setIsPosting(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      <View className="flex-1 bg-black">
        <View className="flex-row items-center justify-between border-b border-zinc-800 px-4 py-3">
          <Pressable onPress={onClose} className="rounded-full p-2">
            <X size={20} color="#a1a1aa" />
          </Pressable>
          <Text className="font-bold text-white">{strings.postNewDevlog}</Text>
          <View className="w-9" />
        </View>

        <ScrollView className="flex-1" contentContainerStyle={{ padding: 16, gap: 20 }} keyboardShouldPersistTaps="handled">
          <View className="flex-row items-center justify-between rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2">
            <Text className="text-xs font-bold uppercase tracking-wider text-zinc-500">{strings.postingTo}</Text>
            <Text numberOfLines={1} className="max-w-[60%] text-sm font-bold text-white">
              {projectTitle}
            </Text>
          </View>

          <View className="gap-2">
            <Text className="text-xs font-bold uppercase tracking-wider text-zinc-400">{strings.headline}</Text>
            <TextInput
              value={title}
              onChangeText={setTitle}
              placeholder={strings.devlogHeadlinePlaceholder}
              placeholderTextColor="#3f3f46"
              editable={!isPosting}
              className="rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-3 font-bold text-white"
            />
          </View>

          <View className="gap-2">
            <Text className="text-xs font-bold uppercase tracking-wider text-zinc-400">{strings.details}</Text>
            <TextInput
              value={content}
              onChangeText={setContent}
              placeholder={strings.devlogDetailsPlaceholder}
              placeholderTextColor="#3f3f46"
              multiline
              editable={!isPosting}
              className="min-h-[140px] rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-3 leading-relaxed text-white"
              textAlignVertical="top"
            />
          </View>

          {mediaItems.length > 0 ? (
            <View className="gap-3">
              <PostMediaGrid items={mediaItems.map((m) => ({ url: m.uri, type: m.kind }))} editable onRemove={removeMedia} />
              {!mediaLimitReached && (
                <Pressable
                  onPress={pickMedia}
                  className="flex-row items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-700 py-2.5"
                >
                  <Plus size={16} color="#a1a1aa" />
                  <Text className="text-xs font-semibold text-zinc-400">{strings.addVisuals}</Text>
                </Pressable>
              )}
            </View>
          ) : (
            <Pressable
              onPress={pickMedia}
              className="items-center gap-3 rounded-2xl border border-dashed border-zinc-800 bg-zinc-950 px-6 py-10"
            >
              <View className="rounded-full border border-zinc-700 bg-zinc-900 p-4">
                <Upload size={24} color="#a1a1aa" />
              </View>
              <Text className="text-base font-bold text-white">{strings.addVisuals}</Text>
              <Text className="text-center text-sm text-zinc-500">{strings.addVisualsDesc}</Text>
            </Pressable>
          )}
        </ScrollView>

        <View className="flex-row gap-3 border-t border-zinc-800 p-5">
          <Pressable onPress={onClose} className="flex-1 items-center rounded-xl py-3">
            <Text className="font-bold text-zinc-400">{strings.cancel}</Text>
          </Pressable>
          <Pressable
            onPress={handleSubmit}
            disabled={!canSubmit}
            className={`flex-1 flex-row items-center justify-center gap-2 rounded-xl py-3 ${canSubmit ? 'bg-blue-600' : 'bg-zinc-700'}`}
          >
            {isPosting ? <ActivityIndicator size="small" color="#ffffff" /> : <Check size={16} color="#ffffff" />}
            <Text className="font-bold text-white">{strings.postDevlog}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}
