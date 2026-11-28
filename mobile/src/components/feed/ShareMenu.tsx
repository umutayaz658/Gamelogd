import { Modal, Pressable, Share, Text, View } from 'react-native';
import { Link as LinkIcon, Share2 } from 'lucide-react-native';
import * as Clipboard from 'expo-clipboard';

import { strings } from '@/lib/strings';
import { useToast } from '@/context/ToastContext';

interface Anchor {
  top: number;
  right: number;
}

interface ShareMenuProps {
  visible: boolean;
  onClose: () => void;
  anchor: Anchor | null;
  url: string;
}

// Port of frontend/src/components/{PostCard,ReviewCard}.tsx's share dropdown — Faz 3
// decision 7: only Copy Link + Share Via here. "Send via DM" is excluded (Faz 5,
// messaging doesn't exist on mobile yet) and "Share Card" is out of scope entirely (a
// separate, Next.js/Satori-rendered feature, not part of this port). Share Via uses RN's
// own native share sheet (`Share.share`) — unlike web's `navigator.share`, this never
// needs a clipboard fallback, it's always available.
export default function ShareMenu({ visible, onClose, anchor, url }: ShareMenuProps) {
  const toast = useToast();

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

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable className="flex-1" onPress={onClose}>
        <View
          style={{ position: 'absolute', top: anchor.top, right: anchor.right }}
          className="w-40 overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900 shadow-2xl"
        >
          <Pressable onPress={handleCopyLink} className="flex-row items-center gap-2.5 px-4 py-3">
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
  );
}
