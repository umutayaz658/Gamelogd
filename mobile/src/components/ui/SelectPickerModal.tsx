import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { Check, X } from 'lucide-react-native';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

export interface SelectOption {
  value: string;
  label: string;
}

interface SelectPickerModalProps {
  visible: boolean;
  onClose: () => void;
  title: string;
  options: SelectOption[];
  value: string;
  onSelect: (value: string) => void;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
const ANIM_DURATION = 180;

// Generic single-select modal — same small-card-with-checkable-rows shape as
// LogGameModal's PlatformPickerModal (multi-select), just closing itself on pick since
// only one value can be selected at a time. Stands in for web's FilterDropdown popover,
// which has no mobile equivalent.
//
// The native `Modal` itself uses `animationType="none"` — its own "fade" transition
// noticeably lags the open/close by up to ~1s on some Android devices (a known native
// Dialog-window quirk, reported across several screens that use this), which reads as
// "laggy" rather than "smooth". The smoothness instead comes from a Reanimated
// opacity+scale fade driven by hand: `modalVisible` keeps the (now instant) native Modal
// mounted slightly past `visible` turning false, just long enough for the fade-out to
// finish playing before the Modal itself actually unmounts.
export default function SelectPickerModal({ visible, onClose, title, options, value, onSelect }: SelectPickerModalProps) {
  const [modalVisible, setModalVisible] = useState(visible);
  const progress = useSharedValue(0);

  // Showing is a pure derivation of `visible` turning true — adjusted synchronously
  // during render (same pattern used elsewhere in this codebase), not an effect, so the
  // native Modal mounts in the very same commit as the fade-in starting. Hiding can't
  // follow the same render-time approach: it has to wait for the fade-out animation to
  // actually finish first, which only an effect/callback can observe.
  if (visible && !modalVisible) {
    setModalVisible(true);
  }

  useEffect(() => {
    if (visible) {
      progress.value = withTiming(1, { duration: ANIM_DURATION });
    } else {
      progress.value = withTiming(0, { duration: ANIM_DURATION }, (finished) => {
        if (finished) runOnJS(setModalVisible)(false);
      });
    }
  }, [visible, progress]);

  const backdropStyle = useAnimatedStyle(() => ({ opacity: progress.value }));
  const cardStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ scale: 0.96 + progress.value * 0.04 }],
  }));

  return (
    <Modal visible={modalVisible} transparent animationType="none" onRequestClose={onClose}>
      <AnimatedPressable
        className="flex-1 items-center justify-center bg-black/60 p-4"
        onPress={onClose}
        style={backdropStyle}
      >
        <Animated.View
          style={[{ maxHeight: '70%' }, cardStyle]}
          className="w-full max-w-sm overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900"
        >
          <View className="flex-row items-center justify-between border-b border-zinc-800 p-4">
            <Text className="text-base font-bold text-white">{title}</Text>
            <Pressable onPress={onClose} hitSlop={8}>
              <X size={18} color="#a1a1aa" />
            </Pressable>
          </View>
          <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ padding: 8 }}>
            {options.map((opt) => {
              const isSelected = opt.value === value;
              return (
                <Pressable
                  key={opt.value}
                  onPress={() => {
                    onSelect(opt.value);
                    onClose();
                  }}
                  className="flex-row items-center justify-between rounded-xl p-3 active:bg-zinc-800"
                >
                  <Text className={isSelected ? 'text-sm font-bold text-emerald-400' : 'text-sm text-zinc-200'}>{opt.label}</Text>
                  {isSelected && <Check size={16} color="#10b981" />}
                </Pressable>
              );
            })}
          </ScrollView>
        </Animated.View>
      </AnimatedPressable>
    </Modal>
  );
}
