import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';

import { getRelativeTime } from '@/lib/utils';
import { strings } from '@/lib/strings';
import { Notification } from '@/types';
import AvatarStack from '@/components/ui/AvatarStack';
import {
  getEffectiveType,
  getMobileTargetHref,
  getNotificationText,
  getSystemTargetUrl,
  isInviteType,
  isSystemNotification,
} from '@/lib/notifications';

interface NotificationRowProps {
  notif: Notification;
  isSelfActor: boolean;
  processingRequest: string | null;
  onAcceptInvite: (targetId: number | undefined, type: ReturnType<typeof getEffectiveType>) => void;
  onDeclineInvite: (targetId: number | undefined, type: ReturnType<typeof getEffectiveType>) => void;
  onApproveFollowRequest: (username: string) => void;
  onRejectFollowRequest: (username: string) => void;
}

// Port of frontend/src/components/NotificationRow.tsx — same row template shared by every
// filter/type, same accept/decline/approve/reject wiring. Only real behavioral difference:
// `clickTarget` goes through getMobileTargetHref's allowlist (Faz 4 decision 6) before
// navigating, since mobile doesn't have every screen web's target_url can point at yet —
// an org/project/message-request notification still renders fully (text, icon, accept/
// decline buttons all work), it just doesn't navigate anywhere when tapped.
export default function NotificationRow({
  notif,
  isSelfActor,
  processingRequest,
  onAcceptInvite,
  onDeclineInvite,
  onApproveFollowRequest,
  onRejectFollowRequest,
}: NotificationRowProps) {
  const type = getEffectiveType(notif.notification_type, notif.verb, isSelfActor);
  const actorCount = notif.actor_count ?? 1;
  const recentActors = notif.recent_actors?.length ? notif.recent_actors : [notif.actor];
  const text = `${getNotificationText(type, notif.verb)}.`;
  const isSystem = isSystemNotification(type);
  const isFollowRequest = type === 'follow_request';
  const isProcessing = processingRequest === notif.actor.username;

  const rawTarget = isSystem
    ? getSystemTargetUrl(type, notif.actor.username, notif.target_url)
    : isFollowRequest
      ? `/${notif.actor.username}`
      : notif.target_url || `/${notif.actor.username}`;
  const clickTarget = getMobileTargetHref(rawTarget);

  const handlePress = () => {
    if (clickTarget) router.push(clickTarget as never);
  };

  if (isSystem) {
    return (
      <Pressable onPress={handlePress} className="flex-row gap-4 p-4 active:bg-zinc-800/30">
        <Text className="flex-1 text-zinc-300">
          {text} <Text className="text-sm text-zinc-500">{getRelativeTime(notif.created_at)}</Text>
        </Text>
      </Pressable>
    );
  }

  return (
    <Pressable onPress={handlePress} className="flex-row items-start gap-4 p-4 active:bg-zinc-800/30">
      <Pressable onPress={() => router.push(`/${notif.actor.username}` as never)} className="flex-shrink-0">
        <AvatarStack users={recentActors} total={actorCount} />
      </Pressable>

      <View className="flex-1">
        <Text>
          <Text
            onPress={() => router.push(`/${notif.actor.username}` as never)}
            className="font-bold text-white"
          >
            {notif.actor.username}
          </Text>{' '}
          {actorCount > 1 && (
            <Text className="text-zinc-400">{strings.andNOthers.replace('{count}', String(actorCount - 1))} </Text>
          )}
          <Text className="text-zinc-400">{text}</Text>{' '}
          <Text className="text-sm text-zinc-500">{getRelativeTime(notif.created_at)}</Text>
        </Text>

        {isInviteType(type) && (
          <View className="mt-3 flex-row gap-2">
            <Pressable
              onPress={() => onAcceptInvite(notif.target_id, type)}
              className="rounded-lg bg-emerald-500 px-4 py-1.5 active:bg-emerald-600"
            >
              <Text className="text-sm font-bold text-white">{strings.accept}</Text>
            </Pressable>
            <Pressable
              onPress={() => onDeclineInvite(notif.target_id, type)}
              className="rounded-lg border border-zinc-700 bg-zinc-800 px-4 py-1.5 active:bg-zinc-700"
            >
              <Text className="text-sm font-bold text-white">{strings.decline}</Text>
            </Pressable>
          </View>
        )}

        {isFollowRequest && (
          <View className="mt-3 flex-row gap-2">
            <Pressable
              onPress={() => onApproveFollowRequest(notif.actor.username)}
              disabled={isProcessing}
              className="flex-row items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-1.5 active:bg-emerald-500 disabled:opacity-50"
            >
              {isProcessing && <ActivityIndicator size="small" color="#ffffff" />}
              <Text className="text-sm font-bold text-white">{strings.accept}</Text>
            </Pressable>
            <Pressable
              onPress={() => onRejectFollowRequest(notif.actor.username)}
              disabled={isProcessing}
              className="flex-row items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 px-4 py-1.5 active:bg-zinc-700 disabled:opacity-50"
            >
              {isProcessing && <ActivityIndicator size="small" color="#ffffff" />}
              <Text className="text-sm font-bold text-white">{strings.decline}</Text>
            </Pressable>
          </View>
        )}
      </View>
    </Pressable>
  );
}
