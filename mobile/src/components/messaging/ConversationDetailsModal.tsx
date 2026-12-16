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
import {
  Ban,
  Bell,
  BellOff,
  Camera,
  Flag,
  LogOut,
  Search,
  Shield,
  Trash2,
  UserMinus,
  X,
} from 'lucide-react-native';
import * as ImagePicker from 'expo-image-picker';
import Animated, { interpolateColor, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import api from '@/lib/api';
import Avatar from '@/components/ui/Avatar';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import ReportModal from '@/components/modals/ReportModal';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { getImageUrl, formatHandle } from '@/lib/utils';
import { strings } from '@/lib/strings';
import { Conversation } from '@/types';
import { getChatAvatarUrl } from '@/components/messaging/ConversationRow';

interface SearchResult {
  id: number;
  content: string;
  sender: { real_name?: string; username: string };
}

interface ConversationDetailsModalProps {
  visible: boolean;
  onClose: () => void;
  conversation: Conversation;
  onRefresh: () => void;
  onLeftOrDeleted: () => void;
  onJumpToMessage: (messageId: number) => void;
}

type PendingAction =
  | { type: 'remove-member'; username: string }
  | { type: 'make-admin'; username: string }
  | { type: 'leave-group' }
  | { type: 'delete-conversation' }
  | { type: 'block-user' };

// Port of frontend/src/app/messages/page.tsx's "Details" drawer (Faz 5 Grup E/G/H) — one
// screen covers both group management (member list/mute/name+avatar/leave/delete) and 1:1
// actions (block/report/delete), exactly like web's single `showDetails` panel branches on
// `is_group`. `window.prompt()` for the report reason (web's own implementation) has no RN
// equivalent, so this reuses the already-generic ReportModal instead — same "different
// technique, same result" allowance as everywhere else in this port.
export default function ConversationDetailsModal({
  visible,
  onClose,
  conversation,
  onRefresh,
  onLeftOrDeleted,
  onJumpToMessage,
}: ConversationDetailsModalProps) {
  const { user } = useAuth();
  const toast = useToast();

  const myMembership = conversation.memberships?.find((m) => m.user.id === user?.id);
  const isMuted = myMembership?.is_muted ?? false;
  const isAdmin = myMembership?.is_admin ?? false;

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const searchRequestRef = useRef(0);

  const [editingName, setEditingName] = useState(conversation.name ?? '');
  const [groupAvatarPicked, setGroupAvatarPicked] = useState<{ uri: string; name: string; type: string } | null>(null);
  const [isSavingDetails, setIsSavingDetails] = useState(false);

  const [addMemberQuery, setAddMemberQuery] = useState('');
  const [addMemberResults, setAddMemberResults] = useState<{ id: number; username: string; avatar: string | null }[]>([]);
  const addMemberRequestRef = useRef(0);

  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [reportModalVisible, setReportModalVisible] = useState(false);

  // Resets edit fields whenever a different conversation is opened — adjusted during
  // render, see https://react.dev/learn/you-might-not-need-an-effect.
  const [prevConversationId, setPrevConversationId] = useState(conversation.id);
  if (conversation.id !== prevConversationId) {
    setPrevConversationId(conversation.id);
    setEditingName(conversation.name ?? '');
    setGroupAvatarPicked(null);
    setSearchQuery('');
    setSearchResults([]);
  }

  // Clearing results when the query becomes empty is adjusted during render (see the
  // conversation-id reset above) so the effect body's only synchronous work is the
  // setTimeout call itself — matching the explore.tsx/bookmarks.tsx precedent elsewhere
  // in this app for the react-hooks/set-state-in-effect rule.
  const [prevSearchQuery, setPrevSearchQuery] = useState(searchQuery);
  if (searchQuery !== prevSearchQuery) {
    setPrevSearchQuery(searchQuery);
    if (!searchQuery.trim()) setSearchResults([]);
  }

  useEffect(() => {
    if (!searchQuery.trim()) return undefined;
    const requestId = ++searchRequestRef.current;
    const timeout = setTimeout(async () => {
      try {
        const { data } = await api.get(`/messages/?conversation_id=${conversation.id}&search=${encodeURIComponent(searchQuery)}`);
        if (requestId === searchRequestRef.current) setSearchResults(data.results);
      } catch (error) {
        console.error('Failed to search messages:', error);
      }
    }, 400);
    return () => clearTimeout(timeout);
  }, [searchQuery, conversation.id]);

  const [prevAddMemberQuery, setPrevAddMemberQuery] = useState(addMemberQuery);
  if (addMemberQuery !== prevAddMemberQuery) {
    setPrevAddMemberQuery(addMemberQuery);
    if (!addMemberQuery.trim()) setAddMemberResults([]);
  }

  useEffect(() => {
    if (!addMemberQuery.trim()) return undefined;
    const requestId = ++addMemberRequestRef.current;
    const timeout = setTimeout(async () => {
      try {
        const { data } = await api.get(`/users/?search=${encodeURIComponent(addMemberQuery)}`);
        if (requestId === addMemberRequestRef.current) setAddMemberResults(data.results ?? data);
      } catch (error) {
        console.error('Failed to search users:', error);
      }
    }, 500);
    return () => clearTimeout(timeout);
  }, [addMemberQuery]);

  // Animated to match web's own `transition-colors duration-200`/`transition-transform
  // duration-200` on this pill (CSS transitions have no RN equivalent — a plain style/
  // className swap just snaps instantly, which is what was happening before this).
  const muteProgress = useSharedValue(isMuted ? 1 : 0);
  useEffect(() => {
    muteProgress.value = withTiming(isMuted ? 1 : 0, { duration: 200 });
  }, [isMuted, muteProgress]);
  const muteTrackStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(muteProgress.value, [0, 1], ['#27272a', '#059669']),
  }));
  const muteDotStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: muteProgress.value * 16 }],
  }));

  const handleToggleMute = async () => {
    try {
      await api.post(`/conversations/${conversation.id}/toggle-mute/`);
      onRefresh();
    } catch (error) {
      console.error('Failed to toggle mute:', error);
    }
  };

  const pickGroupAvatar = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      toast.error(strings.mediaLibraryPermissionRequired);
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.9 });
    if (result.canceled) return;
    const asset = result.assets[0];
    setGroupAvatarPicked({ uri: asset.uri, name: asset.fileName || `group-avatar-${Date.now()}.jpg`, type: asset.mimeType || 'image/jpeg' });
  };

  const hasPendingGroupChanges = editingName !== (conversation.name ?? '') || !!groupAvatarPicked;

  const handleSaveGroupDetails = async () => {
    setIsSavingDetails(true);
    try {
      const formData = new FormData();
      if (editingName.trim()) formData.append('name', editingName);
      if (groupAvatarPicked) formData.append('avatar', groupAvatarPicked as unknown as Blob);
      await api.patch(`/conversations/${conversation.id}/update-group-details/`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setGroupAvatarPicked(null);
      onRefresh();
    } catch (error) {
      console.error('Failed to save group details:', error);
      toast.error(strings.failedToUpdateGroupDetails);
    } finally {
      setIsSavingDetails(false);
    }
  };

  const handleAddMember = async (username: string) => {
    try {
      await api.post(`/conversations/${conversation.id}/add-members/`, { usernames: [username] });
      setAddMemberQuery('');
      setAddMemberResults([]);
      onRefresh();
      toast.success(strings.addedMemberSuccess.replace('{username}', username));
    } catch (error) {
      console.error('Failed to add member:', error);
      toast.error(strings.failedToAddMember);
    }
  };

  const runPendingAction = async () => {
    if (!pendingAction) return;
    try {
      if (pendingAction.type === 'remove-member') {
        await api.post(`/conversations/${conversation.id}/remove-member/`, { username: pendingAction.username });
        onRefresh();
      } else if (pendingAction.type === 'make-admin') {
        await api.post(`/conversations/${conversation.id}/make-admin/`, { username: pendingAction.username });
        onRefresh();
      } else if (pendingAction.type === 'leave-group') {
        await api.post(`/conversations/${conversation.id}/leave/`);
        onLeftOrDeleted();
      } else if (pendingAction.type === 'delete-conversation') {
        await api.delete(`/conversations/${conversation.id}/`);
        onLeftOrDeleted();
      } else if (pendingAction.type === 'block-user') {
        await api.post(`/conversations/${conversation.id}/block-user/`);
        onLeftOrDeleted();
      }
    } catch (error) {
      console.error('Failed action:', pendingAction.type, error);
      toast.error(strings.failedToAddMember);
    }
  };

  const confirmCopy: Record<PendingAction['type'], { title: string; message: string }> = {
    'remove-member': { title: strings.removeMember, message: strings.removeMemberDesc.replace('{username}', pendingAction?.type === 'remove-member' ? pendingAction.username : '') },
    'make-admin': { title: strings.promoteToAdmin, message: strings.promoteToAdminDesc.replace('{username}', pendingAction?.type === 'make-admin' ? pendingAction.username : '') },
    'leave-group': { title: strings.leaveGroup, message: strings.areYouSureLeaveGroup },
    'delete-conversation': { title: conversation.is_group ? strings.deleteGroup : strings.deleteConversation, message: strings.areYouSureDeleteConversation },
    'block-user': { title: strings.block, message: strings.areYouSureBlockUser.replace('{username}', conversation.other_user?.username ?? '') },
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      <View className="flex-1 bg-zinc-950">
        <View className="flex-row items-center justify-between border-b border-zinc-800 p-4">
          <Text className="text-base font-bold text-white">{strings.detailsTitle}</Text>
          <Pressable onPress={onClose} hitSlop={8} className="rounded-full p-1.5">
            <X size={18} color="#71717a" />
          </Pressable>
        </View>

        <ScrollView className="flex-1 p-5" contentContainerStyle={{ gap: 24 }}>
          <Pressable onPress={handleToggleMute} className="flex-row items-center justify-between rounded-2xl border border-zinc-800/80 bg-zinc-900/50 p-3.5">
            <View className="flex-row items-center gap-3">
              {isMuted ? <BellOff size={20} color="#f59e0b" /> : <Bell size={20} color="#10b981" />}
              <Text className="text-sm font-semibold text-zinc-200">{strings.muteNotifications}</Text>
            </View>
            {/* Custom animated pill, not RN's native Switch — the native widget's own
                enforced minimum touch target was inflating this whole row's height past
                web's slim toggle, and looked like a native control instead of matching
                it. Plain style objects, not className, on both Animated.Views — a
                className on reanimated's prebuilt Animated.View silently no-ops (see the
                same fix in ToastOverlay.tsx), so this is hardcoded instead. */}
            <Animated.View style={[{ height: 16, width: 32, borderRadius: 999, padding: 2, justifyContent: 'center' }, muteTrackStyle]}>
              <Animated.View style={[{ height: 12, width: 12, borderRadius: 999, backgroundColor: '#ffffff' }, muteDotStyle]} />
            </Animated.View>
          </Pressable>

          <View className="gap-2">
            <View className="flex-row items-center gap-3 rounded-2xl border border-zinc-800/80 bg-zinc-900/50 px-3.5">
              <Search size={18} color="#a1a1aa" />
              <TextInput
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder={strings.searchInConversation}
                placeholderTextColor="#71717a"
                className="flex-1 py-3.5 text-sm font-semibold text-zinc-200"
              />
            </View>
            {searchResults.map((result) => (
              <Pressable
                key={result.id}
                onPress={() => { onJumpToMessage(result.id); setSearchQuery(''); setSearchResults([]); onClose(); }}
                className="rounded-lg bg-zinc-900/50 p-2"
              >
                <Text className="text-xs text-zinc-500">{result.sender.real_name || result.sender.username}</Text>
                <Text numberOfLines={1} className="text-xs text-zinc-300">{result.content}</Text>
              </Pressable>
            ))}
            {!!searchQuery && searchResults.length === 0 && (
              <Text className="py-2 text-center text-xs text-zinc-500">{strings.noMessagesFound}</Text>
            )}
          </View>

          {conversation.is_group && (
            <View className="gap-4 border-t border-zinc-800 pt-4">
              <Text className="text-xs font-bold uppercase tracking-wider text-zinc-500">{strings.groupSettings}</Text>
              <View className="items-center gap-3">
                <Pressable onPress={isAdmin ? pickGroupAvatar : undefined} className="relative h-20 w-20 overflow-hidden rounded-full border-2 border-zinc-800 bg-zinc-800">
                  <Avatar uri={groupAvatarPicked?.uri ?? getChatAvatarUrl(conversation)} className="h-full w-full" />
                  {isAdmin && (
                    <View className="absolute inset-0 items-center justify-center bg-black/40">
                      <Camera size={18} color="#ffffff" />
                    </View>
                  )}
                </Pressable>
              </View>
              <View className="gap-2">
                <Text className="text-xs font-medium text-zinc-400">{strings.groupName}</Text>
                <TextInput
                  value={editingName}
                  onChangeText={setEditingName}
                  editable={isAdmin}
                  placeholder={strings.enterGroupNamePlaceholder}
                  placeholderTextColor="#71717a"
                  className={`rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-white ${!isAdmin ? 'opacity-50' : ''}`}
                />
              </View>
              {isAdmin && hasPendingGroupChanges && (
                <Pressable onPress={handleSaveGroupDetails} disabled={isSavingDetails} className="items-center rounded-xl bg-emerald-600 py-2">
                  {isSavingDetails ? <ActivityIndicator size="small" color="#ffffff" /> : <Text className="text-xs font-bold text-white">{strings.saveGroupChanges}</Text>}
                </Pressable>
              )}
            </View>
          )}

          {conversation.is_group && (
            <View className="gap-3 border-t border-zinc-800 pt-4">
              <Text className="text-xs font-bold uppercase tracking-wider text-zinc-500">
                {strings.groupMembers} ({conversation.memberships?.length ?? 0})
              </Text>
              {isAdmin && (
                <View>
                  <TextInput
                    value={addMemberQuery}
                    onChangeText={setAddMemberQuery}
                    placeholder={strings.addMemberPlaceholder}
                    placeholderTextColor="#71717a"
                    className="rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs text-white"
                  />
                  {addMemberResults.length > 0 && (
                    <View className="mt-1 gap-1 rounded-xl border border-zinc-800 bg-zinc-900 p-1">
                      {addMemberResults.map((u) => (
                        <Pressable key={u.id} onPress={() => handleAddMember(u.username)} className="flex-row items-center gap-2 rounded-lg p-2">
                          <Avatar uri={getImageUrl(u.avatar, u.username)} className="h-5 w-5 rounded-full bg-zinc-800" />
                          <Text numberOfLines={1} className="text-xs font-semibold text-white">{formatHandle(u.username)}</Text>
                        </Pressable>
                      ))}
                    </View>
                  )}
                </View>
              )}
              <View className="gap-2">
                {conversation.memberships?.map((member) => (
                  <View key={member.id} className="flex-row items-center justify-between py-1.5">
                    <View className="min-w-0 flex-1 flex-row items-center gap-2.5">
                      <Avatar uri={getImageUrl(member.user.avatar, member.user.username)} className="h-8 w-8 rounded-full bg-zinc-800" />
                      <View className="min-w-0 flex-1">
                        <View className="flex-row items-center gap-1.5">
                          <Text numberOfLines={1} className="text-xs font-semibold text-white">{member.user.real_name || member.user.username}</Text>
                          {member.is_admin && <Shield size={11} color="#10b981" />}
                        </View>
                        <Text numberOfLines={1} className="text-[10px] text-zinc-500">{formatHandle(member.user.username)}</Text>
                      </View>
                    </View>
                    {isAdmin && member.user.id !== user?.id && (
                      <View className="flex-row items-center gap-1">
                        {!member.is_admin && (
                          <Pressable onPress={() => setPendingAction({ type: 'make-admin', username: member.user.username })} hitSlop={8} className="p-1.5">
                            <Shield size={14} color="#10b981" />
                          </Pressable>
                        )}
                        <Pressable onPress={() => setPendingAction({ type: 'remove-member', username: member.user.username })} hitSlop={8} className="p-1.5">
                          <UserMinus size={14} color="#ef4444" />
                        </Pressable>
                      </View>
                    )}
                  </View>
                ))}
              </View>
            </View>
          )}

          {!conversation.is_group && (
            <View className="gap-2 border-t border-zinc-800 pt-4">
              <Text className="text-xs font-bold uppercase tracking-wider text-zinc-500">{strings.conversationActions}</Text>
              <Pressable onPress={() => setPendingAction({ type: 'block-user' })} className="flex-row items-center gap-3 rounded-2xl border border-zinc-800/80 bg-zinc-900/50 p-3">
                <Ban size={18} color="#d4d4d8" />
                <Text className="text-sm font-semibold text-zinc-300">{strings.blockUserLabel}</Text>
              </Pressable>
              <Pressable onPress={() => setReportModalVisible(true)} className="flex-row items-center gap-3 rounded-2xl border border-zinc-800/80 bg-zinc-900/50 p-3">
                <Flag size={18} color="#d4d4d8" />
                <Text className="text-sm font-semibold text-zinc-300">{strings.reportConversation}</Text>
              </Pressable>
              <Pressable onPress={() => setPendingAction({ type: 'delete-conversation' })} className="flex-row items-center gap-3 rounded-2xl border border-zinc-800/80 bg-zinc-900/50 p-3">
                <Trash2 size={18} color="#d4d4d8" />
                <Text className="text-sm font-semibold text-zinc-300">{strings.deleteConversation}</Text>
              </Pressable>
            </View>
          )}

          {conversation.is_group && (
            <View className="gap-2 border-t border-zinc-800 pt-4">
              <Pressable onPress={() => setPendingAction({ type: 'leave-group' })} className="flex-row items-center justify-center gap-2 rounded-2xl border border-red-900/30 bg-red-950/20 p-3">
                <LogOut size={18} color="#ef4444" />
                <Text className="text-sm font-bold text-red-500">{strings.leaveGroup}</Text>
              </Pressable>
              <Pressable onPress={() => setReportModalVisible(true)} className="flex-row items-center justify-center gap-2 p-2.5">
                <Flag size={14} color="#71717a" />
                <Text className="text-xs text-zinc-500">{strings.reportGroup}</Text>
              </Pressable>
              {isAdmin && (
                <Pressable onPress={() => setPendingAction({ type: 'delete-conversation' })} className="flex-row items-center justify-center gap-2 p-2.5">
                  <Trash2 size={14} color="#71717a" />
                  <Text className="text-xs text-zinc-500">{strings.deleteGroup}</Text>
                </Pressable>
              )}
            </View>
          )}
        </ScrollView>
      </View>

      <ConfirmDialog
        visible={pendingAction !== null}
        onClose={() => setPendingAction(null)}
        onConfirm={runPendingAction}
        title={pendingAction ? confirmCopy[pendingAction.type].title : ''}
        message={pendingAction ? confirmCopy[pendingAction.type].message : ''}
        isDanger={pendingAction?.type !== 'make-admin'}
      />
      <ReportModal visible={reportModalVisible} onClose={() => setReportModalVisible(false)} targetType="conversation" targetId={conversation.id} />
    </Modal>
  );
}
