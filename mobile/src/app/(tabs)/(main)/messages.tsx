import { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, TextInput, View, Text } from 'react-native';
import { router } from 'expo-router';
import { Bell, BellOff, Plus, Search } from 'lucide-react-native';
import useSWR from 'swr';

import api, { fetcher } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { useBottomInset } from '@/context/BottomInsetContext';
import { useRealtimeSocket } from '@/lib/realtimeSocket';
import { strings } from '@/lib/strings';
import { Conversation } from '@/types';
import ConversationRow, { getChatName } from '@/components/messaging/ConversationRow';
import NewChatModal from '@/components/messaging/NewChatModal';

type InboxTab = 'all' | 'requests';

// Port of frontend/src/app/messages/page.tsx's conversation-list sidebar (Faz 5 Grup B)
// — MessagesDrawer.tsx's popup chrome has no mobile equivalent (hidden lg:flex on web
// too), so this ports the sidebar's actual content/behavior, not that wrapper. Live
// updates arrive via `conversation.updated` (see RealtimeSocketProvider) instead of web's
// old "only refetches after an explicit action" staleness — a real improvement, not just
// parity, per this phase's own realtime rebuild.
export default function MessagesScreen() {
  const { user } = useAuth();
  const bottomInset = useBottomInset();
  const { subscribe } = useRealtimeSocket();

  const { data, mutate } = useSWR<Conversation[]>('/conversations/', fetcher);
  const conversations = data ?? [];

  const [searchQuery, setSearchQuery] = useState('');
  const [inboxTab, setInboxTab] = useState<InboxTab>('all');
  const [dndMode, setDndMode] = useState(user?.dnd_mode ?? false);
  const [isNewChatOpen, setIsNewChatOpen] = useState(false);

  // Resyncs the local optimistic-toggle state whenever the underlying user record's own
  // dnd_mode changes (e.g. after AuthContext refetches /users/me/) — adjusted during
  // render rather than in an effect, see https://react.dev/learn/you-might-not-need-an-effect.
  const [prevUserDnd, setPrevUserDnd] = useState(user?.dnd_mode ?? false);
  if ((user?.dnd_mode ?? false) !== prevUserDnd) {
    setPrevUserDnd(user?.dnd_mode ?? false);
    setDndMode(user?.dnd_mode ?? false);
  }

  useEffect(() => {
    return subscribe((event) => {
      if (event.type === 'conversation.updated') mutate();
    });
  }, [subscribe, mutate]);

  const handleToggleDnd = async () => {
    const next = !dndMode;
    setDndMode(next);
    try {
      await api.patch('/users/me/', { dnd_mode: next });
    } catch (error) {
      console.error('Failed to toggle DND:', error);
      setDndMode(!next);
    }
  };

  const pendingRequestConversations = conversations.filter((chat) => !chat.is_group && chat.is_pending_invite);

  const baseList = inboxTab === 'requests' ? pendingRequestConversations : conversations;
  const filteredConversations = baseList.filter((chat) => {
    if (!searchQuery.trim()) return true;
    const query = searchQuery.toLowerCase();
    return (
      getChatName(chat).toLowerCase().includes(query) ||
      (chat.other_user?.username?.toLowerCase().includes(query) ?? false)
    );
  });

  const renderItem = useCallback(
    ({ item }: { item: Conversation }) => (
      <ConversationRow chat={item} isActive={false} onPress={() => router.push(`/messages/${item.id}` as never)} />
    ),
    []
  );

  const header = (
    <>
      <View className="flex-row items-center justify-between p-4">
        <Text className="text-xl font-bold text-white">{strings.messages}</Text>
        <View className="flex-row items-center gap-1">
          <Pressable onPress={handleToggleDnd} hitSlop={8} className="rounded-full p-2">
            {dndMode ? <BellOff size={18} color="#f59e0b" /> : <Bell size={18} color="#71717a" />}
          </Pressable>
          <Pressable onPress={() => setIsNewChatOpen(true)} hitSlop={8} className="rounded-full p-2">
            <Plus size={20} color="#10b981" />
          </Pressable>
        </View>
      </View>

      <View className="px-4 pb-4">
        <View className="relative">
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder={strings.searchMessagesPlaceholder}
            placeholderTextColor="#71717a"
            className="rounded-full border border-zinc-800 bg-zinc-900 py-2 pl-10 pr-4 text-sm text-white"
          />
          <View style={{ position: 'absolute', left: 14, top: 10 }}>
            <Search size={16} color="#71717a" />
          </View>
        </View>

        <View className="mt-3 flex-row gap-2">
          {(
            [
              { key: 'all' as const, label: strings.all },
              { key: 'requests' as const, label: strings.messageRequest },
            ]
          ).map((tab) => {
            const active = inboxTab === tab.key;
            return (
              <Pressable
                key={tab.key}
                onPress={() => setInboxTab(tab.key)}
                className={`flex-row items-center gap-1.5 rounded-full px-3 py-1.5 ${active ? 'bg-emerald-600' : 'bg-zinc-900'}`}
              >
                <Text className={`text-xs font-bold ${active ? 'text-white' : 'text-zinc-400'}`}>{tab.label}</Text>
                {tab.key === 'requests' && pendingRequestConversations.length > 0 && (
                  <View className={`rounded-full border px-1.5 py-0.5 ${active ? 'border-white/30 bg-white/20' : 'border-zinc-600/50 bg-zinc-700/50'}`}>
                    <Text className="text-[10px] font-bold text-white">{pendingRequestConversations.length}</Text>
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>
      </View>
    </>
  );

  const empty = (
    <View className="items-center p-4">
      <Text className="text-sm text-zinc-500">
        {conversations.length === 0 ? strings.noConversationsYet : strings.noResultsFound}
      </Text>
    </View>
  );

  return (
    <>
      <FlatList
        data={filteredConversations}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderItem}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        contentContainerStyle={{ paddingBottom: bottomInset + 16 }}
        className="bg-zinc-950"
      />
      <NewChatModal
        visible={isNewChatOpen}
        onClose={() => setIsNewChatOpen(false)}
        onChatStarted={(conversationId) => {
          setIsNewChatOpen(false);
          mutate();
          router.push(`/messages/${conversationId}` as never);
        }}
      />
    </>
  );
}
