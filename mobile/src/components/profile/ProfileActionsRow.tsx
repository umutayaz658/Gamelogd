import { ComponentRef, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { MessageSquare, MoreHorizontal, Pencil } from 'lucide-react-native';

import FollowButton from './FollowButton';
import ProfileOverflowMenu from './ProfileOverflowMenu';
import EditProfileModal from './EditProfileModal';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import ReportModal from '@/components/modals/ReportModal';
import api from '@/lib/api';
import { useAuthGate } from '@/context/AuthGateContext';
import { useToast } from '@/context/ToastContext';
import { strings } from '@/lib/strings';
import { User } from '@/types';

interface ProfileActionsRowProps {
  profileUser: User;
  isOwnProfile: boolean;
  onUpdate: (patch: Partial<User>) => void;
  onRefetch: () => void;
}

// Port of ProfileClient.tsx's mobile name-row action slot. On mobile, Message isn't a
// separate button — web's own comment notes the row only has room for two elements
// (3-dot + Follow), so Message lives inside the 3-dot dropdown alongside Mute/Report/
// Block. Step 6 added Follow, step 7 added the 3-dot menu's real Mute/Report/Block
// actions, step 8 wires Edit Profile to the real EditProfileModal. Step 15 (Faz 5 Grup I)
// wires Message to the real `/conversations/start_chat/` + thread navigation, mirroring
// web's own handleMessage exactly.
export default function ProfileActionsRow({ profileUser, isOwnProfile, onUpdate, onRefetch }: ProfileActionsRowProps) {
  const toast = useToast();
  const { requireAuth } = useAuthGate();
  const triggerRef = useRef<ComponentRef<typeof View>>(null);
  const [menuVisible, setMenuVisible] = useState(false);
  const [anchor, setAnchor] = useState<{ top: number; left: number } | null>(null);
  const [confirmVisible, setConfirmVisible] = useState(false);
  const [reportVisible, setReportVisible] = useState(false);
  const [editVisible, setEditVisible] = useState(false);

  if (profileUser.has_blocked_me) return null;

  if (isOwnProfile) {
    return (
      <>
        <Pressable
          onPress={() => setEditVisible(true)}
          className="flex-shrink-0 flex-row items-center gap-2 rounded-lg border border-zinc-700 px-3 py-1.5"
        >
          <Pencil size={14} color="#d4d4d8" />
          <Text className="text-sm font-medium text-zinc-300">{strings.editProfile}</Text>
        </Pressable>
        <EditProfileModal
          visible={editVisible}
          onClose={() => setEditVisible(false)}
          user={profileUser}
          onUpdate={(updated) => onUpdate(updated)}
        />
      </>
    );
  }

  const isBlocked = !!profileUser.is_blocked;
  const isMuted = !!profileUser.is_muted;

  const openMenu = () => {
    // `left: x` (the 3-dot button's own measured position), not a fixed screen-edge
    // offset — the menu's left edge now lines up with the button's own left edge,
    // matching web's mobile view (ProfileClient.tsx's own `absolute left-0` for this
    // exact menu, per explicit request).
    triggerRef.current?.measureInWindow((x, y, _width, height) => {
      setAnchor({ top: y + height + 4, left: x });
      setMenuVisible(true);
    });
  };

  const handleMuteToggle = async () => {
    try {
      await api.post(`/users/${profileUser.username}/${isMuted ? 'unmute' : 'mute'}/`);
      onUpdate({ is_muted: !isMuted });
    } catch (error) {
      console.error('Failed to toggle mute status:', error);
      toast.error(strings.failedToUpdateMuteStatus);
    }
  };

  const handleMessage = async () => {
    if (requireAuth('message')) return;
    try {
      const { data } = await api.post('/conversations/start_chat/', { username: profileUser.username });
      router.push(`/messages/${data.id}` as never);
    } catch (error) {
      console.error('Failed to start chat:', error);
      toast.error(strings.failedToStartChat);
    }
  };

  const handleBlockConfirm = async () => {
    try {
      if (isBlocked) {
        await api.post(`/users/${profileUser.username}/unblock/`);
        onUpdate({ is_blocked: false });
      } else {
        await api.post(`/users/${profileUser.username}/block/`);
        onUpdate({
          is_blocked: true,
          is_following: false,
          followers_count: profileUser.followers_count ? Math.max(0, profileUser.followers_count - 1) : 0,
        });
      }
      onRefetch();
    } catch (error) {
      console.error('Failed to toggle block status:', error);
      toast.error(strings.failedToUpdateBlockStatus);
    }
  };

  return (
    <View className="flex-shrink-0 flex-row items-center gap-2">
      <View ref={triggerRef} collapsable={false}>
        <Pressable onPress={openMenu} className="rounded-lg border border-zinc-700 bg-zinc-800 p-2">
          <MoreHorizontal size={16} color="#ffffff" />
        </Pressable>
      </View>
      {/* Standalone, between the 3-dot and Follow — used to live inside the 3-dot
          dropdown (saves space), but that buried it an extra tap away for a very common
          action; a small icon-only button fits without crowding the row (same change on
          web's own mobile view). */}
      {!isBlocked && (
        <Pressable onPress={handleMessage} className="rounded-lg border border-zinc-700 bg-zinc-800 p-2">
          <MessageSquare size={16} color="#ffffff" />
        </Pressable>
      )}
      {!isBlocked && (
        <FollowButton
          username={profileUser.username}
          isFollowing={!!profileUser.is_following}
          isRequested={!!profileUser.is_requested}
          isPrivateProfile={!!profileUser.settings?.privateProfile}
          followersCount={profileUser.followers_count || 0}
          onUpdate={onUpdate}
        />
      )}

      <ProfileOverflowMenu
        visible={menuVisible}
        onClose={() => setMenuVisible(false)}
        anchor={anchor}
        isMuted={isMuted}
        isBlocked={isBlocked}
        onMuteToggle={handleMuteToggle}
        onReport={() => setReportVisible(true)}
        onBlockToggle={() => setConfirmVisible(true)}
      />

      <ConfirmDialog
        visible={confirmVisible}
        onClose={() => setConfirmVisible(false)}
        onConfirm={handleBlockConfirm}
        title={isBlocked ? 'Unblock User' : 'Block User'}
        message={
          isBlocked
            ? `Are you sure you want to unblock @${profileUser.username}?`
            : `Are you sure you want to block @${profileUser.username}?`
        }
        confirmText={isBlocked ? strings.unblock : strings.block}
        isDanger={!isBlocked}
      />

      <ReportModal visible={reportVisible} onClose={() => setReportVisible(false)} targetType="user" targetId={profileUser.id} />
    </View>
  );
}
