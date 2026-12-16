import { Modal, Pressable, Text, View } from 'react-native';

import { strings } from '@/lib/strings';

interface Anchor {
  top: number;
  left: number;
}

interface ProfileOverflowMenuProps {
  visible: boolean;
  onClose: () => void;
  anchor: Anchor | null;
  isMuted: boolean;
  isBlocked: boolean;
  onMuteToggle: () => void;
  onReport: () => void;
  onBlockToggle: () => void;
}

// Port of ProfileClient.tsx's mobile 3-dot dropdown (Mute/Unmute + Report +
// Block/Unblock). Message used to live here too (the row only had room for 3-dot +
// Follow) but now has its own standalone icon button between them — see
// ProfileActionsRow.tsx — same change made on web. Positioned via a measured anchor (the
// 3-dot button's on-screen coordinates) rather than web's CSS `absolute left-0 mt-2`,
// since RN has no equivalent relative-positioning-from-parent shorthand — `left` lines up
// with the button's own left edge either way.
export default function ProfileOverflowMenu({
  visible,
  onClose,
  anchor,
  isMuted,
  isBlocked,
  onMuteToggle,
  onReport,
  onBlockToggle,
}: ProfileOverflowMenuProps) {
  if (!anchor) return null;

  const item = (label: string, onPress: () => void, danger = false) => (
    <Pressable
      onPress={() => {
        onClose();
        onPress();
      }}
      className="rounded-lg px-3 py-2"
    >
      <Text className={`text-xs font-bold ${danger ? 'text-red-500' : 'text-zinc-300'}`}>{label}</Text>
    </Pressable>
  );

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable className="flex-1" onPress={onClose}>
        <View
          style={{ position: 'absolute', top: anchor.top, left: anchor.left }}
          className="w-40 gap-0.5 rounded-xl border border-zinc-800 bg-zinc-900 p-1 shadow-2xl"
        >
          {item(isMuted ? strings.unmuteUser : strings.muteUser, onMuteToggle)}
          {item(strings.reportUser, onReport)}
          {item(isBlocked ? strings.unblock : strings.block, onBlockToggle, true)}
        </View>
      </Pressable>
    </Modal>
  );
}
