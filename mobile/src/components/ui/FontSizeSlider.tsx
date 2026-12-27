import { useEffect, useState } from 'react';
import { LayoutChangeEvent, Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

export type FontSize = 'Small' | 'Medium' | 'Large';

const STEPS: FontSize[] = ['Small', 'Medium', 'Large'];
const THUMB_SIZE = 20;

interface FontSizeSliderProps {
  value: FontSize;
  onChange: (value: FontSize) => void;
}

// Mirrors web's <input type="range"> 3-step slider visually (track + round thumb,
// Small/Medium/Large) — a real continuous slider control isn't worth a new native
// dependency for 3 discrete stops, so this is tap-to-jump between them instead, same
// end result. Doesn't resize anything yet; see strings.ts's own note on why.
export default function FontSizeSlider({ value, onChange }: FontSizeSliderProps) {
  const [trackWidth, setTrackWidth] = useState(0);
  const progress = useSharedValue(STEPS.indexOf(value) / (STEPS.length - 1));

  useEffect(() => {
    progress.value = withTiming(STEPS.indexOf(value) / (STEPS.length - 1), { duration: 150 });
  }, [value, progress]);

  const thumbStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: progress.value * Math.max(trackWidth - THUMB_SIZE, 0) }],
  }));

  const handleLayout = (e: LayoutChangeEvent) => setTrackWidth(e.nativeEvent.layout.width);

  return (
    <View className="h-5 w-full justify-center" onLayout={handleLayout}>
      <View className="h-2 w-full rounded-lg bg-zinc-800" />
      <Animated.View
        style={[
          { position: 'absolute', width: THUMB_SIZE, height: THUMB_SIZE, borderRadius: THUMB_SIZE / 2, backgroundColor: '#10b981' },
          thumbStyle,
        ]}
      />
      <View className="absolute inset-0 flex-row">
        {STEPS.map((step) => (
          <Pressable key={step} className="flex-1" onPress={() => onChange(step)} />
        ))}
      </View>
    </View>
  );
}
