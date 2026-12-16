import { Pressable, Text, View } from 'react-native';
import { BellOff } from 'lucide-react-native';

import Avatar from '@/components/ui/Avatar';
import { getImageUrl } from '@/lib/utils';
import { strings } from '@/lib/strings';
import { Conversation } from '@/types';
import { useAuth } from '@/context/AuthContext';

const BLOCKED_PLACEHOLDER_AVATAR = 'https://ui-avatars.com/api/?name=%3F&background=3f3f46&color=a1a1aa';

// Matches web's exact `toLocaleTimeString([], { hour: '2-digit', minute: '2-digit',
// hour12: false })` — a literal HH:MM, not a relative "2h ago" (that's getRelativeTime,
// used elsewhere for posts — a genuinely different format, not interchangeable here).
function formatHHMM(timestamp: string): string {
  const date = new Date(timestamp);
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

// Byte-identical to web's own getChatName/getChatAvatar (frontend/src/app/messages/
// page.tsx) — including its "?" placeholder avatar URL for a blocked relationship, so
// Avatar.tsx's ui-avatars.com special-case renders it the same way web does.
export function getChatName(chat: Conversation): string {
  if (chat.is_group) return chat.name || 'Group Chat';
  if (chat.other_user?.is_blocked) {
    return `${chat.other_user?.real_name || chat.other_user?.username} (Blocked)`;
  }
  if (chat.other_user?.has_blocked_me) {
    return 'Gamer';
  }
  return chat.other_user?.real_name || chat.other_user?.username || 'Gamer Chat';
}

export function getChatAvatarUrl(chat: Conversation): string {
  if (chat.is_group) {
    return chat.avatar || 'https://images.unsplash.com/photo-1582213782179-e0d53f98f2ca?q=80&w=100&auto=format&fit=crop';
  }
  if (chat.other_user?.is_blocked || chat.other_user?.has_blocked_me) {
    return BLOCKED_PLACEHOLDER_AVATAR;
  }
  return getImageUrl(chat.other_user?.avatar, chat.other_user?.username);
}

interface ConversationRowProps {
  chat: Conversation;
  isActive: boolean;
  onPress: () => void;
}

export default function ConversationRow({ chat, isActive, onPress }: ConversationRowProps) {
  const { user } = useAuth();
  const isMuted = !!chat.memberships?.find((m) => m.user.id === user?.id)?.is_muted;
  const name = getChatName(chat);

  return (
    <Pressable
      onPress={onPress}
      className={`flex-row items-center gap-4 border-b border-zinc-900/50 p-4 active:bg-zinc-900/50 ${isActive ? 'bg-zinc-900' : ''}`}
    >
      <View className="relative">
        <Avatar uri={getChatAvatarUrl(chat)} className="h-12 w-12 rounded-full bg-zinc-800" />
        {chat.is_group && (
          <View className="absolute -bottom-1 -right-1 rounded border border-zinc-800 bg-zinc-900 px-1">
            <Text className="text-[9px] font-bold text-zinc-500">{strings.groupBadge}</Text>
          </View>
        )}
        {chat.is_pending_invite && (
          <View className="absolute -right-1 -top-1 rounded border border-amber-600 bg-amber-500 px-1">
            <Text className="text-[8px] font-bold text-black">{strings.inviteBadge}</Text>
          </View>
        )}
      </View>

      <View className="min-w-0 flex-1">
        <View className="mb-1 flex-row items-baseline justify-between">
          <Text numberOfLines={1} className="flex-1 text-sm font-bold text-white">
            {name}
          </Text>
          <View className="ml-2 flex-row items-center gap-1">
            {isMuted && <BellOff size={12} color="#71717a" />}
            {chat.last_message && (
              <Text className="whitespace-nowrap text-xs text-zinc-500">
                {formatHHMM(chat.last_message.created_at)}
              </Text>
            )}
          </View>
        </View>
        <View className="flex-row items-center justify-between">
          <Text
            numberOfLines={1}
            className={`flex-1 text-sm ${chat.unread_count > 0 ? 'font-medium text-white' : 'text-zinc-500'}`}
          >
            {chat.last_message ? (
              `${chat.last_message.sender_username === user?.username ? strings.youPrefix : `${chat.last_message.sender_username}: `}${chat.last_message.content || strings.sentAnAttachment}`
            ) : (
              <Text className="italic text-zinc-500">{strings.noMessagesYet}</Text>
            )}
          </Text>
          {chat.unread_count > 0 && (
            <View className="ml-2 h-5 w-5 items-center justify-center rounded-full bg-emerald-500">
              <Text className="text-xs font-bold text-black">{chat.unread_count}</Text>
            </View>
          )}
        </View>
      </View>
    </Pressable>
  );
}
