import { Modal, Pressable, Text, View } from 'react-native';
import { List, Pencil, Repeat2 } from 'lucide-react-native';

import { strings } from '@/lib/strings';

interface Anchor {
  top: number;
  left: number;
}

interface RepostMenuProps {
  visible: boolean;
  onClose: () => void;
  anchor: Anchor | null;
  kind: 'post' | 'review';
  /** Post only — Review has no direct/content-less repost (Faz 3 karar 14). */
  isReposted?: boolean;
  onRepostToggle?: () => void;
  onQuote: () => void;
  onViewQuotes: () => void;
}

// Shared by PostCardReadOnly (3 items: Repost/Quote/View Quotes) and ReviewCardReadOnly
// (2 items: Quote/View Quotes — no toggle row) — mirrors frontend/src/components/
// {PostCard,ReviewCard}.tsx's near-identical repost dropdown. Positioned via a measured
// anchor + Modal, same reasoning as ProfileOverflowMenu.tsx: both cards render inside a
// FlatList, where a plain position:'absolute' child would get clipped/scrolled with the
// card instead of staying anchored to its on-screen position.
export default function RepostMenu({ visible, onClose, anchor, kind, isReposted, onRepostToggle, onQuote, onViewQuotes }: RepostMenuProps) {
  if (!anchor) return null;

  const items: { icon: React.ReactNode; label: string; onPress: () => void }[] = [];
  if (kind === 'post' && onRepostToggle) {
    items.push({
      icon: <Repeat2 size={14} color="#d4d4d8" />,
      label: isReposted ? strings.undoRepost : strings.repost,
      onPress: onRepostToggle,
    });
  }
  items.push({
    icon: <Pencil size={14} color="#d4d4d8" />,
    label: kind === 'review' ? strings.quoteReview : strings.quotePost,
    onPress: onQuote,
  });
  items.push({ icon: <List size={14} color="#d4d4d8" />, label: strings.viewQuotes, onPress: onViewQuotes });

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable className="flex-1" onPress={onClose}>
        <View
          style={{ position: 'absolute', top: anchor.top, left: anchor.left }}
          className="w-36 overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900 shadow-2xl"
        >
          {items.map((it, idx) => (
            <Pressable
              key={it.label}
              onPress={() => {
                onClose();
                it.onPress();
              }}
              className={`flex-row items-center gap-2 px-3 py-2.5 ${idx > 0 ? 'border-t border-zinc-800' : ''}`}
            >
              {it.icon}
              <Text className="text-xs font-bold text-zinc-300">{it.label}</Text>
            </Pressable>
          ))}
        </View>
      </Pressable>
    </Modal>
  );
}
