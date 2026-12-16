import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Pressable, Text, TextInput, View } from 'react-native';
import { Check, Search, Send, X } from 'lucide-react-native';

import api from '@/lib/api';
import Avatar from '@/components/ui/Avatar';
import { useToast } from '@/context/ToastContext';
import { formatHandle } from '@/lib/utils';
import { strings } from '@/lib/strings';
import { Conversation } from '@/types';
import { getChatAvatarUrl, getChatName } from './ConversationRow';

interface ShareToConversationModalProps {
  visible: boolean;
  onClose: () => void;
  itemType: 'post' | 'review' | 'news';
  itemId: number;
  title: string;
}

// Port of frontend/src/components/ShareModal.tsx — Faz 5 Grup I, the "Send via DM" share
// option deferred since Faz 3 (ShareMenu.tsx's own comment), now that messaging exists.
// Select-then-send-once (a WhatsApp-style "forward" flow), not independent per-row sends
// — the user explicitly asked for this over web's original per-row design, on both
// platforms, after the per-row buttons left a big empty gap under a short chat list.
export default function ShareToConversationModal({ visible, onClose, itemType, itemId, title }: ShareToConversationModalProps) {
  const toast = useToast();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [comment, setComment] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [isSending, setIsSending] = useState(false);
  const requestRef = useRef(0);

  // Resets on close and fetches fresh on open — adjusted during render, not an effect,
  // see https://react.dev/learn/you-might-not-need-an-effect.
  const [prevVisible, setPrevVisible] = useState(visible);
  if (visible !== prevVisible) {
    setPrevVisible(visible);
    if (!visible) {
      setSearchQuery('');
      setComment('');
      setSelectedIds(new Set());
    }
  }

  useEffect(() => {
    if (!visible) return undefined;
    // The only synchronous statement here is the setTimeout call itself — the actual
    // fetch + setIsLoading(true) run inside it, same pattern used in explore.tsx/
    // bookmarks.tsx for the react-hooks/set-state-in-effect rule.
    const timeout = setTimeout(() => {
      const requestId = ++requestRef.current;
      setIsLoading(true);
      api
        .get('/conversations/')
        .then(({ data }) => {
          if (requestId === requestRef.current) setConversations(data.results ?? data);
        })
        .catch((error) => console.error('Failed to fetch conversations for sharing:', error))
        .finally(() => {
          if (requestId === requestRef.current) setIsLoading(false);
        });
    }, 0);
    return () => clearTimeout(timeout);
  }, [visible]);

  const toggleSelected = (chatId: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(chatId)) next.delete(chatId);
      else next.add(chatId);
      return next;
    });
  };

  const handleSendAll = async () => {
    if (selectedIds.size === 0 || isSending) return;
    setIsSending(true);
    const payload: Record<string, unknown> = { content: comment.trim() };
    if (itemType === 'post') payload.shared_post = itemId;
    if (itemType === 'review') payload.shared_review = itemId;
    if (itemType === 'news') payload.shared_news = itemId;

    const results = await Promise.allSettled(
      Array.from(selectedIds).map((chatId) => api.post('/messages/', { ...payload, conversation: chatId }))
    );
    const sentCount = results.filter((r) => r.status === 'fulfilled').length;
    setIsSending(false);

    if (sentCount > 0) {
      toast.success(strings.sentToNChats.replace('{count}', String(sentCount)));
    }
    if (sentCount < selectedIds.size) {
      toast.error(strings.failedToShareItem);
    }
    if (sentCount > 0) onClose();
  };

  const query = searchQuery.trim().toLowerCase();
  const filteredChats = query ? conversations.filter((chat) => getChatName(chat).toLowerCase().includes(query)) : conversations;

  return (
    <Modal visible={visible} animationType="fade" transparent onRequestClose={onClose}>
      <Pressable className="flex-1 items-center justify-center bg-black/70 p-4" onPress={onClose}>
        <Pressable onPress={() => {}} className="max-h-[80%] w-full max-w-md overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900">
          <View className="flex-row items-center justify-between bg-zinc-900/50 p-4">
            <View className="min-w-0 flex-1 pr-3">
              <Text className="text-base font-bold text-white">{strings.sendToChat}</Text>
              <Text numberOfLines={1} className="text-xs text-zinc-500">
                {strings.sharingLabel} {title}
              </Text>
            </View>
            <Pressable onPress={onClose} hitSlop={8} className="rounded-full p-1.5">
              <X size={18} color="#a1a1aa" />
            </Pressable>
          </View>

          <View className="p-3">
            <View className="flex-row items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950 px-3">
              <Search size={16} color="#71717a" />
              <TextInput
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder={strings.searchChatsPlaceholder}
                placeholderTextColor="#71717a"
                className="flex-1 py-2.5 text-sm text-white"
              />
            </View>
          </View>

          {isLoading ? (
            <View className="items-center justify-center p-12">
              <ActivityIndicator size="small" color="#10b981" />
            </View>
          ) : (
            <FlatList
              data={filteredChats}
              keyExtractor={(item) => String(item.id)}
              contentContainerStyle={{ padding: 8 }}
              ListEmptyComponent={<Text className="py-12 text-center text-sm text-zinc-500">{strings.noConversationsFound}</Text>}
              renderItem={({ item: chat }) => {
                const isSelected = selectedIds.has(chat.id);
                const chatUsername = chat.is_group ? strings.groupLabel : formatHandle(chat.other_user?.username ?? '');
                return (
                  <Pressable onPress={() => toggleSelected(chat.id)} className="flex-row items-center justify-between rounded-xl p-3">
                    <View className="min-w-0 flex-1 flex-row items-center gap-3">
                      <Avatar uri={getChatAvatarUrl(chat)} className="h-10 w-10 rounded-full bg-zinc-800" />
                      <View className="min-w-0 flex-1">
                        <Text numberOfLines={1} className="text-sm font-bold text-white">{getChatName(chat)}</Text>
                        <Text numberOfLines={1} className="text-xs text-zinc-500">{chatUsername}</Text>
                      </View>
                    </View>
                    <View
                      className={`items-center justify-center rounded-full border ${isSelected ? 'border-emerald-600 bg-emerald-600' : 'border-zinc-700 bg-transparent'}`}
                      style={{ width: 22, height: 22 }}
                    >
                      {isSelected && <Check size={14} color="#ffffff" />}
                    </View>
                  </Pressable>
                );
              }}
            />
          )}

          <View className="flex-row items-center gap-2 p-3">
            <TextInput
              value={comment}
              onChangeText={setComment}
              placeholder={strings.addMessageOptionalPlaceholder}
              placeholderTextColor="#71717a"
              className="flex-1 rounded-full border border-zinc-800 bg-zinc-950 px-4 py-2.5 text-sm text-white"
            />
            <Pressable
              onPress={handleSendAll}
              disabled={selectedIds.size === 0 || isSending}
              className={`items-center justify-center rounded-full p-2.5 ${selectedIds.size > 0 ? 'bg-emerald-600' : 'bg-zinc-800'}`}
            >
              {isSending ? <ActivityIndicator size="small" color="#ffffff" /> : <Send size={18} color="#ffffff" />}
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
