import { Modal, Pressable, View } from 'react-native';

interface ComposerPopoverProps {
  visible: boolean;
  onClose: () => void;
  // Screen coordinates for the popover's top-left corner (measured from the toolbar via
  // View.measureInWindow — see PostComposerForm.tsx).
  top: number;
  left: number;
  children: React.ReactNode;
}

// The GIF/emoji pickers render through a Modal instead of sitting absolutely positioned
// inline in the composer — both live inside the status/review detail screen's own
// top-level FlatList (PostComposerForm is its ListHeaderComponent), and a scrollable
// nested that deep inside another FlatList's header reliably loses its own scroll
// gesture to the outer list on Android — `nestedScrollEnabled` didn't resolve it on this
// RN/Fabric version, confirmed by testing on a real device. A Modal renders its content
// as a separate native root, entirely outside that view hierarchy, so its own FlatList
// scrolls independently of the page behind it, and touches inside it aren't delayed by
// the outer list's gesture arbitration either (this was also making the emoji category
// tabs — plain Pressables, not scrollables — feel laggy).
export default function ComposerPopover({ visible, onClose, top, left, children }: ComposerPopoverProps) {
  if (!visible) return null;

  return (
    <Modal transparent visible={visible} animationType="fade" onRequestClose={onClose}>
      <Pressable style={{ flex: 1 }} onPress={onClose}>
        <View style={{ position: 'absolute', top, left }}>
          {/* No-op Pressable, not a plain View — claims any touch inside the popover's
              own bounds so it doesn't fall through to the backdrop's onPress and close
              itself (same reasoning as the poll block's wrapper in PostCardReadOnly.tsx). */}
          <Pressable onPress={() => {}}>{children}</Pressable>
        </View>
      </Pressable>
    </Modal>
  );
}
