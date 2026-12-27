import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, Text, View } from 'react-native';

import Avatar from '@/components/ui/Avatar';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import api from '@/lib/api';
import { useBottomInset } from '@/context/BottomInsetContext';
import { formatHandle, getImageUrl } from '@/lib/utils';
import { strings } from '@/lib/strings';
import SettingsCategoryHeader from '@/components/settings/SettingsCategoryHeader';

interface BlockedUser {
  id: number;
  username: string;
  real_name?: string;
  avatar?: string;
}

// Port of settings/page.tsx's "Blocked Users" tab.
export default function SettingsBlockedScreen() {
  const bottomInset = useBottomInset();
  const [blockedUsers, setBlockedUsers] = useState<BlockedUser[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [unblockTarget, setUnblockTarget] = useState<BlockedUser | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data } = await api.get('/users/blocked-users/');
        if (!cancelled) setBlockedUsers(data);
      } catch {
        // Best effort — list just stays empty on failure.
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleUnblock = async () => {
    const target = unblockTarget;
    if (!target) return;
    try {
      await api.post(`/users/${target.username}/unblock/`);
      setBlockedUsers((prev) => prev.filter((u) => u.id !== target.id));
    } catch {
      // Best effort — matches web, which also doesn't surface this failure to the user.
    }
  };

  return (
    <View className="flex-1 bg-zinc-950">
      <SettingsCategoryHeader label={strings.blockedUsersTitle} />
      <View className="px-4">
        <Text className="text-sm text-zinc-400">{strings.blockedUsersDesc}</Text>
      </View>

      {isLoading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="small" color="#10b981" />
        </View>
      ) : (
        <FlatList
          data={blockedUsers}
          keyExtractor={(u) => String(u.id)}
          contentContainerStyle={{ padding: 16, paddingBottom: bottomInset + 16, gap: 12 }}
          ListEmptyComponent={
            <View className="items-center rounded-2xl border border-dashed border-zinc-800 py-12">
              <Text className="text-zinc-500">{strings.noBlockedUsersYet}</Text>
            </View>
          }
          renderItem={({ item }) => (
            <View className="flex-row items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950/40 p-3.5">
              <View className="flex-1 flex-row items-center gap-3">
                <View className="h-10 w-10 overflow-hidden rounded-full border border-zinc-700/50 bg-zinc-800">
                  <Avatar uri={getImageUrl(item.avatar, item.username)} style={{ flex: 1 }} />
                </View>
                <View className="flex-1">
                  <Text numberOfLines={1} className="text-sm font-bold text-white">
                    {item.real_name || item.username}
                  </Text>
                  <Text numberOfLines={1} className="text-xs text-zinc-500">
                    {formatHandle(item.username)}
                  </Text>
                </View>
              </View>
              <Pressable
                onPress={() => setUnblockTarget(item)}
                className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5"
              >
                <Text className="text-xs font-bold text-zinc-300">{strings.unblock}</Text>
              </Pressable>
            </View>
          )}
        />
      )}

      <ConfirmDialog
        visible={!!unblockTarget}
        onClose={() => setUnblockTarget(null)}
        onConfirm={handleUnblock}
        title={strings.unblockUserLabel}
        message={unblockTarget ? strings.areYouSureUnblock.replace('{username}', unblockTarget.username) : ''}
        confirmText={strings.unblock}
      />
    </View>
  );
}
