import { useState } from 'react';
import { Modal, Pressable, Share, Text, View } from 'react-native';
import { Link as LinkIcon, Send, Share2 } from 'lucide-react-native';
import * as Clipboard from 'expo-clipboard';

import { strings } from '@/lib/strings';
import { useToast } from '@/context/ToastContext';
import { useAuthGate } from '@/context/AuthGateContext';
import ShareToConversationModal from '@/components/messaging/ShareToConversationModal';

interface Anchor {
  top: number;
  right: number;
}

interface ShareMenuProps {
  visible: boolean;
  onClose: () => void;
  anchor: Anchor | null;
  url: string;
  /** "Send via DM" needs these to build the shared_post/shared_review payload — ShareCard
   * image sharing is a separate, out-of-scope feature (Next.js/Satori-rendered), not part
   * of this port, so there's no third option here beyond web's own Copy Link/Share Via/DM. */
  itemType: 'post' | 'review' | 'news';
  itemId: number;
  title: string;
}

// Port of frontend/src/components/{PostCard,ReviewCard}.tsx's share dropdown. Faz 3
// decision 7 deferred "Send via DM" until messaging existed (Faz 5) — it's wired now,
// reusing ShareToConversationModal.tsx (ShareModal.tsx's port). Share Via uses RN's own
// native share sheet (`Share.share`) — unlike web's `navigator.share`, this never needs a
// clipboard fallback, it's always available.
export default function ShareMenu({ visible, onClose, anchor, url, itemType, itemId, title }: ShareMenuProps) {
  const toast = useToast();
  const { requireAuth } = useAuthGate();
  const [dmModalVisible, setDmModalVisible] = useState(false);

  if (!anchor) return null;

  const handleCopyLink = async () => {
    onClose();
    await Clipboard.setStringAsync(url);
    toast.success(strings.linkCopied);
  };

  const handleShareVia = async () => {
    onClose();
    try {
      await Share.share({ url, message: url });
    } catch {
      // User dismissed the native share sheet — not an error.
    }
  };

  const handleSendViaDm = () => {
    onClose();
    if (requireAuth('message')) return;
    setDmModalVisible(true);
  };

  return (
    <>
      <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
        <Pressable className="flex-1" onPress={onClose}>
          <View
            style={{ position: 'absolute', top: anchor.top, right: anchor.right }}
            className="w-56 overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900 shadow-2xl"
          >
            <Pressable onPress={handleSendViaDm} className="flex-row items-center gap-2.5 px-4 py-3">
              <Send size={14} color="#10b981" />
              <Text numberOfLines={1} className="flex-1 text-xs font-semibold text-zinc-300">{strings.sendViaDm}</Text>
            </Pressable>
            <Pressable onPress={handleCopyLink} className="flex-row items-center gap-2.5 border-t border-zinc-800 px-4 py-3">
              <LinkIcon size={14} color="#d4d4d8" />
              <Text className="text-xs font-semibold text-zinc-300">{strings.copyLink}</Text>
            </Pressable>
            <Pressable onPress={handleShareVia} className="flex-row items-center gap-2.5 border-t border-zinc-800 px-4 py-3">
              <Share2 size={14} color="#d4d4d8" />
              <Text className="text-xs font-semibold text-zinc-300">{strings.shareVia}</Text>
            </Pressable>
          </View>
        </Pressable>
      </Modal>
      <ShareToConversationModal
        visible={dmModalVisible}
        onClose={() => setDmModalVisible(false)}
        itemType={itemType}
        itemId={itemId}
        title={title}
      />
    </>
  );
}
