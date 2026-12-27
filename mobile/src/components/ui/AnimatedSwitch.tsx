import { useEffect } from 'react';
import { Pressable } from 'react-native';
import Animated, { Easing, interpolateColor, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

interface AnimatedSwitchProps {
  value: boolean;
  onValueChange: (value: boolean) => void;
  disabled?: boolean;
}

const TRACK_WIDTH = 44;
const TRACK_HEIGHT = 24;
const THUMB_SIZE = 20;
const INSET = 2;
const TRAVEL = TRACK_WIDTH - THUMB_SIZE - INSET * 2;

const OFF_COLOR = '#3f3f46'; // zinc-700
const ON_COLOR = '#10b981'; // emerald-500

// Mirrors web's own Switch.tsx exactly — h-6 w-11 track, h-5 w-5 thumb, 200ms
// ease-in-out transition on both track color and thumb position. RN's built-in
// <Switch> delegates to the OS's own native control instead, which doesn't animate
// smoothly (often an instant jump, no custom easing) and looks nothing like web's —
// this reimplements the same visual with Reanimated so both actually match.
export default function AnimatedSwitch({ value, onValueChange, disabled }: AnimatedSwitchProps) {
  const progress = useSharedValue(value ? 1 : 0);

  useEffect(() => {
    progress.value = withTiming(value ? 1 : 0, { duration: 200, easing: Easing.inOut(Easing.ease) });
  }, [value, progress]);

  const trackStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(progress.value, [0, 1], [OFF_COLOR, ON_COLOR]),
  }));

  const thumbStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: progress.value * TRAVEL }],
  }));

  return (
    <Pressable onPress={() => onValueChange(!value)} disabled={disabled} hitSlop={8}>
      <Animated.View
        style={[
          {
            width: TRACK_WIDTH,
            height: TRACK_HEIGHT,
            borderRadius: TRACK_HEIGHT / 2,
            padding: INSET,
            opacity: disabled ? 0.5 : 1,
          },
          trackStyle,
        ]}
      >
        <Animated.View
          style={[
            { width: THUMB_SIZE, height: THUMB_SIZE, borderRadius: THUMB_SIZE / 2, backgroundColor: '#ffffff' },
            thumbStyle,
          ]}
        />
      </Animated.View>
    </Pressable>
  );
}
