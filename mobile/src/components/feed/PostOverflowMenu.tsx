import { Modal, Pressable, Text, View } from 'react-native';
import { Ban, Flag, Trash2, VolumeX, EyeOff } from 'lucide-react-native';

import { strings } from '@/lib/strings';

interface Anchor {
  top: number;
  right: number;
}

interface PostOverflowMenuProps {
  visible: boolean;
  onClose: () => void;
  anchor: Anchor | null;
  kind: 'post' | 'review';
  isOwnContent: boolean;
  // Always true for a review (no org/project authorship concept there) — for a post,
  // mirrors web's `author.type === 'user'` check: you can't mute/block/report an
  // organisation or project the way you can a real account.
  authorIsUser: boolean;
  onDelete: () => void;
  onNotInterested: () => void;
  onMuteAuthor: () => void;
  onBlockAuthor: () => void;
  onReport: () => void;
}

// Shared by PostCardReadOnly and ReviewCardReadOnly (Faz 3 Grup F step 23) — mirrors
// frontend/src/components/{PostCard,ReviewCard}.tsx's near-identical 3-dot dropdown.
// Positioned via a measured anchor + Modal, same reasoning as RepostMenu.tsx/
// ProfileOverflowMenu.tsx: both cards render inside a FlatList, where a plain
// position:'absolute' child would get clipped/scrolled with the card instead of staying
// anchored to its on-screen position. No Copy Link item here — web's own dropdown had it
// duplicated in both this menu and the Share menu, fixed on both platforms to live only
// in ShareMenu.tsx/the Share dropdown.
export default function PostOverflowMenu({
  visible,
  onClose,
  anchor,
  kind,
  isOwnContent,
  authorIsUser,
  onDelete,
  onNotInterested,
  onMuteAuthor,
  onBlockAuthor,
  onReport,
}: PostOverflowMenuProps) {
  if (!anchor) return null;

  const showModerationItems = authorIsUser && !isOwnContent;

  const item = (icon: React.ReactNode, label: string, onPress: () => void, danger = false) => (
    <Pressable
      onPress={() => {
        onClose();
        onPress();
      }}
      className="flex-row items-center gap-2.5 px-4 py-3"
    >
      {icon}
      <Text className={`text-sm font-medium ${danger ? 'text-red-500' : 'text-zinc-300'}`}>{label}</Text>
    </Pressable>
  );

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable className="flex-1" onPress={onClose}>
        <View
          style={{ position: 'absolute', top: anchor.top, right: anchor.right }}
          className="w-52 overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900 shadow-2xl"
        >
          {isOwnContent &&
            item(
              <Trash2 size={16} color="#ef4444" />,
              kind === 'review' ? strings.deleteReview : strings.deletePost,
              onDelete,
              true
            )}
          {showModerationItems && (
            <>
              {item(<EyeOff size={16} color="#d4d4d8" />, strings.notInterested, onNotInterested)}
              {item(<VolumeX size={16} color="#d4d4d8" />, strings.muteUser, onMuteAuthor)}
              {item(<Ban size={16} color="#d4d4d8" />, strings.block, onBlockAuthor)}
              {item(
                <Flag size={16} color="#ef4444" />,
                kind === 'review' ? strings.reportReview : strings.reportPost,
                onReport,
                true
              )}
            </>
          )}
        </View>
      </Pressable>
    </Modal>
  );
}
