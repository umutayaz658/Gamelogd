import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { ArrowLeft, Camera, Check, Search, X } from 'lucide-react-native';
import * as ImagePicker from 'expo-image-picker';

import Avatar from '@/components/ui/Avatar';
import api from '@/lib/api';
import { getImageUrl, formatHandle } from '@/lib/utils';
import { useToast } from '@/context/ToastContext';
import { strings } from '@/lib/strings';
import { User } from '@/types';

interface NewChatModalProps {
  visible: boolean;
  onClose: () => void;
  onChatStarted: (conversationId: number) => void;
}

type Step = 'select' | 'group-details';

interface PickedAvatar {
  uri: string;
  name: string;
  type: string;
}

// Port of frontend/src/components/NewChatModal.tsx (Faz 5 Grup C) — search → multi-select
// → either start_chat (1 selected) or a second group-details step (2+ selected) →
// create_group. Full-screen Modal, matching EditProfileModal/LogGameModal's own
// established convention for a substantial contextual-action surface.
export default function NewChatModal({ visible, onClose, onChatStarted }: NewChatModalProps) {
  const toast = useToast();
  const [searchQuery, setSearchQuery] = useState('');
  const [results, setResults] = useState<User[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isStartingChat, setIsStartingChat] = useState(false);

  const [selectedUsers, setSelectedUsers] = useState<User[]>([]);
  const [step, setStep] = useState<Step>('select');
  const [groupName, setGroupName] = useState('');
  const [groupAvatar, setGroupAvatar] = useState<PickedAvatar | null>(null);

  const requestIdRef = useRef(0);

  // Resets every field back to its default whenever the modal closes — adjusted during
  // render (not an effect), same pattern as messages.tsx's own dnd resync above.
  const [prevVisible, setPrevVisible] = useState(visible);
  if (visible !== prevVisible) {
    setPrevVisible(visible);
    if (!visible) {
      setSearchQuery('');
      setResults([]);
      setSelectedUsers([]);
      setStep('select');
      setGroupName('');
      setGroupAvatar(null);
    }
  }

  // Also adjusted during render: clearing stale results the instant the query becomes
  // empty, rather than from inside the debounced-fetch effect below (which only runs the
  // one real side effect — the deferred API call — matching explore.tsx's own precedent
  // for keeping an effect's only synchronous work a setTimeout call, not a setState one).
  const queryIsEmpty = !searchQuery.trim();
  const [prevQueryEmpty, setPrevQueryEmpty] = useState(queryIsEmpty);
  if (queryIsEmpty !== prevQueryEmpty) {
    setPrevQueryEmpty(queryIsEmpty);
    if (queryIsEmpty) setResults([]);
  }

  useEffect(() => {
    if (!searchQuery.trim()) return undefined;
    const requestId = ++requestIdRef.current;
    const timeout = setTimeout(async () => {
      setIsLoading(true);
      try {
        const { data } = await api.get(`/users/?search=${encodeURIComponent(searchQuery)}`);
        if (requestId !== requestIdRef.current) return;
        setResults(data.results ?? data);
      } catch (error) {
        console.error('Failed to search users:', error);
      } finally {
        if (requestId === requestIdRef.current) setIsLoading(false);
      }
    }, 500);
    return () => clearTimeout(timeout);
  }, [searchQuery]);

  const toggleUserSelection = (user: User) => {
    setSelectedUsers((prev) => (prev.some((u) => u.id === user.id) ? prev.filter((u) => u.id !== user.id) : [...prev, user]));
  };

  const pickGroupAvatar = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      toast.error(strings.mediaLibraryPermissionRequired);
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.9,
    });
    if (result.canceled) return;
    const asset = result.assets[0];
    setGroupAvatar({ uri: asset.uri, name: asset.fileName || `group-avatar-${Date.now()}.jpg`, type: asset.mimeType || 'image/jpeg' });
  };

  const handleCreateChat = async () => {
    if (selectedUsers.length === 0) return;
    if (selectedUsers.length > 1) {
      setStep('group-details');
      return;
    }
    setIsStartingChat(true);
    try {
      const { data } = await api.post('/conversations/start_chat/', { username: selectedUsers[0].username });
      onChatStarted(data.id);
    } catch (error) {
      console.error('Failed to start chat:', error);
      toast.error(strings.failedToStartChat);
    } finally {
      setIsStartingChat(false);
    }
  };

  const handleCreateGroup = async () => {
    if (selectedUsers.length < 2) return;
    setIsStartingChat(true);
    try {
      const formData = new FormData();
      formData.append('name', groupName.trim() || strings.groupChatLabel);
      selectedUsers.forEach((u) => formData.append('usernames', u.username));
      if (groupAvatar) {
        formData.append('avatar', groupAvatar as unknown as Blob);
      }
      const { data } = await api.post('/conversations/create_group/', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      onChatStarted(data.id);
    } catch (error) {
      console.error('Failed to create group:', error);
      toast.error(strings.failedToCreateGroup);
    } finally {
      setIsStartingChat(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      <View className="flex-1 bg-zinc-950">
        <View className="flex-row items-center justify-between border-b border-zinc-800 p-4">
          <View className="flex-row items-center gap-2">
            {step === 'group-details' && (
              <Pressable onPress={() => setStep('select')} hitSlop={8} className="rounded-full p-1.5">
                <ArrowLeft size={20} color="#a1a1aa" />
              </Pressable>
            )}
            <Text className="text-lg font-bold text-white">
              {step === 'select' ? strings.newMessage : strings.createGroup}
            </Text>
          </View>
          <Pressable onPress={onClose} hitSlop={8} className="rounded-full p-2">
            <X size={20} color="#a1a1aa" />
          </Pressable>
        </View>

        {step === 'select' ? (
          <>
            <View className="border-b border-zinc-800 p-4">
              <View className="relative">
                <TextInput
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  placeholder={strings.searchPeople}
                  placeholderTextColor="#71717a"
                  autoFocus
                  className="rounded-xl border border-zinc-800 bg-zinc-950 py-2.5 pl-10 pr-4 text-white"
                />
                <View style={{ position: 'absolute', left: 12, top: 12 }}>
                  <Search size={18} color="#71717a" />
                </View>
              </View>
            </View>

            {selectedUsers.length > 0 && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={{ maxHeight: 56 }}
                className="border-b border-zinc-800 bg-zinc-900/30"
                contentContainerStyle={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12 }}
              >
                {selectedUsers.map((u) => (
                  <View
                    key={u.id}
                    style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start' }}
                    className="gap-1.5 rounded-full border border-emerald-900/50 bg-emerald-950/40 py-1 pl-1.5 pr-2.5"
                  >
                    <Avatar uri={getImageUrl(u.avatar, u.username)} className="h-5 w-5 rounded-full bg-zinc-800" />
                    <Text numberOfLines={1} className="text-xs font-semibold text-emerald-300">{formatHandle(u.username)}</Text>
                    <Pressable onPress={() => toggleUserSelection(u)} hitSlop={6}>
                      <X size={12} color="#10b981" />
                    </Pressable>
                  </View>
                ))}
              </ScrollView>
            )}

            <ScrollView className="flex-1 p-2">
              {isLoading ? (
                <View className="items-center py-8">
                  <ActivityIndicator size="small" color="#10b981" />
                </View>
              ) : results.length > 0 ? (
                results.map((u) => {
                  const isSelected = selectedUsers.some((su) => su.id === u.id);
                  return (
                    <Pressable
                      key={u.id}
                      onPress={() => toggleUserSelection(u)}
                      disabled={isStartingChat}
                      className={`flex-row items-center gap-3 rounded-xl p-3 ${isSelected ? 'border border-zinc-800 bg-zinc-800/40' : ''}`}
                    >
                      <Avatar uri={getImageUrl(u.avatar, u.username)} className="h-10 w-10 rounded-full bg-zinc-800" />
                      <View className="min-w-0 flex-1">
                        <Text numberOfLines={1} className="font-bold text-white">
                          {u.real_name || u.username}
                        </Text>
                        <Text numberOfLines={1} className="text-xs text-zinc-500">
                          {formatHandle(u.username)}
                        </Text>
                      </View>
                      <View
                        className={`h-5 w-5 items-center justify-center rounded-md border ${isSelected ? 'border-emerald-500 bg-emerald-600' : 'border-zinc-700'}`}
                      >
                        {isSelected && <Check size={14} color="#ffffff" />}
                      </View>
                    </Pressable>
                  );
                })
              ) : searchQuery ? (
                <Text className="py-8 text-center text-zinc-500">{strings.noUsersFound}</Text>
              ) : (
                <Text className="py-8 text-center text-sm text-zinc-550">{strings.typeToSearchUsers}</Text>
              )}
            </ScrollView>

            {selectedUsers.length > 0 && (
              <View className="border-t border-zinc-800 p-4">
                <Pressable
                  onPress={handleCreateChat}
                  disabled={isStartingChat}
                  className="flex-row items-center justify-center rounded-xl bg-emerald-600 py-3"
                >
                  {isStartingChat ? (
                    <ActivityIndicator size="small" color="#ffffff" />
                  ) : (
                    <Text className="font-bold text-white">
                      {selectedUsers.length === 1 ? strings.startChat : `${strings.next} (${selectedUsers.length} ${strings.selected})`}
                    </Text>
                  )}
                </Pressable>
              </View>
            )}
          </>
        ) : (
          <>
            <ScrollView className="flex-1 p-6">
              <View className="items-center gap-2">
                <Pressable
                  onPress={pickGroupAvatar}
                  className="h-24 w-24 items-center justify-center rounded-full border-2 border-dashed border-zinc-750 bg-zinc-850"
                >
                  {groupAvatar ? (
                    <Avatar uri={groupAvatar.uri} className="h-24 w-24 rounded-full" />
                  ) : (
                    <>
                      <Camera size={24} color="#71717a" />
                      <Text className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                        {strings.photo}
                      </Text>
                    </>
                  )}
                </Pressable>
                <Text className="text-xs text-zinc-500">{strings.addGroupPhotoOptional}</Text>
              </View>

              <View className="mt-6 gap-2">
                <Text className="text-xs font-bold uppercase tracking-wide text-zinc-400">{strings.groupName}</Text>
                <TextInput
                  value={groupName}
                  onChangeText={setGroupName}
                  placeholder={strings.enterGroupNamePlaceholder}
                  placeholderTextColor="#71717a"
                  maxLength={50}
                  className="rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-2.5 font-semibold text-white"
                />
              </View>

              <View className="mt-6 gap-2">
                <Text className="text-xs font-bold uppercase tracking-wide text-zinc-400">
                  {strings.membersLabel} ({selectedUsers.length})
                </Text>
                <View className="gap-2 rounded-xl border border-zinc-800 bg-zinc-900/10 p-3">
                  {selectedUsers.map((u) => (
                    <View key={u.id} className="flex-row items-center gap-3">
                      <Avatar uri={getImageUrl(u.avatar, u.username)} className="h-6 w-6 rounded-full bg-zinc-850" />
                      <Text className="text-xs font-semibold text-zinc-300">
                        {u.real_name || u.username} ({formatHandle(u.username)})
                      </Text>
                    </View>
                  ))}
                </View>
              </View>
            </ScrollView>

            <View className="border-t border-zinc-800 p-4">
              <Pressable
                onPress={handleCreateGroup}
                disabled={isStartingChat || !groupName.trim()}
                className={`items-center rounded-xl py-3 ${isStartingChat || !groupName.trim() ? 'bg-emerald-600/50' : 'bg-emerald-600'}`}
              >
                {isStartingChat ? <ActivityIndicator size="small" color="#ffffff" /> : <Text className="font-bold text-white">{strings.createGroup}</Text>}
              </Pressable>
            </View>
          </>
        )}
      </View>
    </Modal>
  );
}
