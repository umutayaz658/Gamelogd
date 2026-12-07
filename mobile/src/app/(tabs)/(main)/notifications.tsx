import { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { Bell } from 'lucide-react-native';
import useSWR from 'swr';

import api, { fetcher } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { useNotifications } from '@/context/NotificationContext';
import { useBottomInset } from '@/context/BottomInsetContext';
import { strings } from '@/lib/strings';
import { Notification } from '@/types';
import NotificationRow from '@/components/notifications/NotificationRow';
import { getEffectiveType, getFilterGroup, getInviteEndpoints } from '@/lib/notifications';

type FilterKey = 'all' | 'follow_requests' | 'mentions';

// Port of frontend/src/app/notifications/page.tsx — same filter pills (All/Follow
// Requests/Mentions), same 20s poll (matches NotificationContext's own badge-count
// cadence), same accept/decline/approve/reject wiring, same optimistic removal from the
// list on success. FlatList instead of a plain `.map()` (Faz 2's own established
// perf-pitfall fix) with a memoized renderItem.
export default function NotificationsScreen() {
  const { user } = useAuth();
  const bottomInset = useBottomInset();
  const { markNotificationsRead } = useNotifications();
  const [filter, setFilter] = useState<FilterKey>('all');
  const [processingRequest, setProcessingRequest] = useState<string | null>(null);

  const { data, mutate } = useSWR<Notification[]>(user ? '/notifications/' : null, fetcher, {
    refreshInterval: 20000,
    revalidateOnFocus: true,
  });
  const notifications = data ?? [];
  const isLoading = !data && !!user;

  useEffect(() => {
    if (data) markNotificationsRead();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  const handleAcceptInvite = async (targetId: number | undefined, type: ReturnType<typeof getEffectiveType>) => {
    if (!targetId) return;
    try {
      const endpoints = getInviteEndpoints(type, targetId);
      await api.post(endpoints.accept);
      mutate((prev) => prev?.filter((n) => n.target_id !== targetId), { revalidate: false });
    } catch (error) {
      console.error('Failed to accept invite:', error);
    }
  };

  const handleDeclineInvite = async (targetId: number | undefined, type: ReturnType<typeof getEffectiveType>) => {
    if (!targetId) return;
    try {
      const endpoints = getInviteEndpoints(type, targetId);
      if (endpoints.declineMethod === 'delete') {
        await api.delete(endpoints.decline);
      } else {
        await api.post(endpoints.decline);
      }
      mutate((prev) => prev?.filter((n) => n.target_id !== targetId), { revalidate: false });
    } catch (error) {
      console.error('Failed to decline invite:', error);
    }
  };

  const handleApproveFollowRequest = async (username: string) => {
    setProcessingRequest(username);
    try {
      await api.post(`/users/${username}/approve-request/`);
      mutate((prev) => prev?.filter((n) => !(n.verb.includes('requested to follow') && n.actor.username === username)), {
        revalidate: false,
      });
    } catch (error) {
      console.error('Failed to approve follow request:', error);
    } finally {
      setProcessingRequest(null);
    }
  };

  const handleRejectFollowRequest = async (username: string) => {
    setProcessingRequest(username);
    try {
      await api.post(`/users/${username}/reject-request/`);
      mutate((prev) => prev?.filter((n) => !(n.verb.includes('requested to follow') && n.actor.username === username)), {
        revalidate: false,
      });
    } catch (error) {
      console.error('Failed to reject follow request:', error);
    } finally {
      setProcessingRequest(null);
    }
  };

  const isSelfActor = (notif: Notification) => !!user && notif.actor.id === user.id;

  const filteredNotifications = notifications.filter((notif) => {
    if (filter === 'all') return true;
    const type = getEffectiveType(notif.notification_type, notif.verb, isSelfActor(notif));
    const group = getFilterGroup(type);
    return filter === 'mentions' ? group === 'mentions' : group === 'follow_requests';
  });

  const pendingRequestCount = notifications.filter(
    (n) => getFilterGroup(getEffectiveType(n.notification_type, n.verb, isSelfActor(n))) === 'follow_requests'
  ).length;

  const renderItem = useCallback(
    ({ item }: { item: Notification }) => (
      <NotificationRow
        notif={item}
        isSelfActor={isSelfActor(item)}
        processingRequest={processingRequest}
        onAcceptInvite={handleAcceptInvite}
        onDeclineInvite={handleDeclineInvite}
        onApproveFollowRequest={handleApproveFollowRequest}
        onRejectFollowRequest={handleRejectFollowRequest}
      />
    ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [processingRequest, user]
  );

  const filterPills: { key: FilterKey; label: string }[] = [
    { key: 'all', label: strings.all },
    { key: 'follow_requests', label: strings.followRequests },
    { key: 'mentions', label: strings.mentions },
  ];

  // `p-4` + `border-b` here, not on the FlatList's contentContainerStyle — matches web's
  // own header div exactly (`p-4 border-b border-zinc-800`), which keeps this flush with
  // each NotificationRow's own `p-4` below instead of double-padding them out of alignment
  // (the FlatList itself carries no horizontal/top padding at all, see contentContainerStyle).
  const header = (
    <View className="border-b border-zinc-800 p-4">
      <Text className="mb-4 text-xl font-bold text-white">{strings.notifications}</Text>
      <View className="flex-row gap-2">
        {filterPills.map((pill) => {
          const active = filter === pill.key;
          return (
            <Pressable
              key={pill.key}
              onPress={() => setFilter(pill.key)}
              className={`flex-row items-center gap-1.5 rounded-full px-4 py-1.5 ${active ? 'bg-emerald-600' : 'bg-zinc-800'}`}
            >
              <Text className={`text-sm font-bold ${active ? 'text-white' : 'text-zinc-400'}`}>{pill.label}</Text>
              {pill.key === 'follow_requests' && pendingRequestCount > 0 && (
                <View className={`rounded-full border px-1.5 py-0.5 ${active ? 'border-white/30 bg-white/20' : 'border-zinc-600/50 bg-zinc-700/50'}`}>
                  <Text className="text-[10px] font-bold text-white">{pendingRequestCount}</Text>
                </View>
              )}
            </Pressable>
          );
        })}
      </View>
    </View>
  );

  const empty = isLoading ? undefined : (
    <View className="items-center py-12">
      <View className="mb-4 rounded-full bg-zinc-800/50 p-4">
        <Bell size={32} color="#52525b" />
      </View>
      <Text className="font-medium text-zinc-500">{strings.noNotifications}</Text>
    </View>
  );

  return (
    <FlatList
      data={filteredNotifications}
      keyExtractor={(item) => String(item.id)}
      renderItem={renderItem}
      ListHeaderComponent={header}
      ListEmptyComponent={empty}
      ItemSeparatorComponent={() => <View className="h-px bg-zinc-800" />}
      contentContainerStyle={{ padding: 16, paddingBottom: bottomInset + 16 }}
      className="bg-zinc-950"
    />
  );
}
