import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, Text, TextInput, View } from 'react-native';
import { Ban, Dumbbell, Flag, Lightbulb, Pizza, Plane, Search, Smile, Trees, Users, type LucideIcon } from 'lucide-react-native';
// Used as a pure emoji dataset, not for its UI — rn-emoji-keyboard's own `EmojiKeyboard`
// renderer calls `InteractionManager.runAfterInteractions`, an API this RN version
// (0.88) removed from core entirely (throws instead of running the callback), and even
// patching just that call still left the category tabs glitching (content jumping,
// blanking out) under this app's constrained inline-popover layout, not the full-screen
// bottom sheet the library is built around. Its bundled emoji data + categories are fine
// on their own, so this is a small custom category+grid picker built on top of them —
// exactly the "no suitable native-ish library → build a simple control" fallback already
// used for the poll duration stepper.
import { emojisByCategory, type EmojisByCategory } from 'rn-emoji-keyboard';

import { strings } from '@/lib/strings';

// Not re-exported from the package's public entrypoint (only EmojisByCategory/EmojiType
// are) — derived from the field that already has this shape instead of a private import.
type EmojiEntry = EmojisByCategory['data'][number];

interface EmojiPickerProps {
  onSelected: (emoji: string) => void;
  /** Fills its parent edge-to-edge instead of the default fixed 300x320 floating-popover
   * card — the messaging thread screen docks this flush above the composer like a
   * keyboard (own container provides the height) rather than going through
   * ComposerPopover's floating Modal. */
  docked?: boolean;
  numColumns?: number;
}

const CATEGORIES = emojisByCategory as EmojisByCategory[];

const CATEGORY_ICONS: Partial<Record<EmojisByCategory['title'], LucideIcon>> = {
  smileys_emotion: Smile,
  people_body: Users,
  animals_nature: Trees,
  food_drink: Pizza,
  travel_places: Plane,
  activities: Dumbbell,
  objects: Lightbulb,
  symbols: Ban,
  flags: Flag,
};

const MAX_SEARCH_RESULTS = 100;
const ITEM_HEIGHT = 40;

export default function EmojiPicker({ onSelected, docked = false, numColumns = 7 }: EmojiPickerProps) {
  // activeCategory drives the tab row (cheap: 9 small icons) and updates the instant the
  // user taps, so the tap always gets an immediate visual response. renderedCategory
  // drives the actual grid and lags one animation frame behind on purpose — rendering
  // ~28 native <Text> emoji glyphs at once is measurably expensive on Android (color-
  // emoji glyphs are full bitmap composites, not simple vector text) and was blocking the
  // tap's own feedback from painting first, which is what read as the picker "freezing"
  // for about a second — confirmed by testing: the GIF picker (image-based, no text
  // glyphs) opens instantly through the same popover/Modal plumbing, only this one was
  // slow. Starting renderedCategory at null (not 0) applies the same deferral to the very
  // first paint when the picker opens, not just later category switches.
  const [activeCategory, setActiveCategory] = useState(0);
  const [renderedCategory, setRenderedCategory] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const listRef = useRef<FlatList<EmojiEntry>>(null);

  useEffect(() => {
    const frame = requestAnimationFrame(() => setRenderedCategory(activeCategory));
    return () => cancelAnimationFrame(frame);
  }, [activeCategory]);

  const results = useMemo<EmojiEntry[]>(() => {
    const query = search.trim().toLowerCase();
    if (!query) return renderedCategory !== null ? CATEGORIES[renderedCategory]?.data ?? [] : [];

    const matches: EmojiEntry[] = [];
    for (const category of CATEGORIES) {
      for (const emoji of category.data) {
        if (emoji.name.toLowerCase().includes(query) || emoji.keywords?.some((k) => k.toLowerCase().includes(query))) {
          matches.push(emoji);
          if (matches.length >= MAX_SEARCH_RESULTS) return matches;
        }
      }
    }
    return matches;
  }, [renderedCategory, search]);

  // Switching category swaps in a whole new (differently-sized) data array — without
  // this, a list left scrolled halfway down the previous category keeps that same
  // scroll offset, so a shorter new category can render as an empty page until scrolled
  // back up by hand, looking exactly like the tab press "did nothing" for a second.
  useEffect(() => {
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, [renderedCategory, search]);

  const renderItem = useCallback(
    ({ item }: { item: EmojiEntry }) => (
      <Pressable onPress={() => onSelected(item.emoji)} style={{ height: ITEM_HEIGHT }} className="flex-1 items-center justify-center">
        <Text style={{ fontSize: 22 }}>{item.emoji}</Text>
      </Pressable>
    ),
    [onSelected]
  );

  const keyExtractor = useCallback((item: EmojiEntry, index: number) => `${item.name}-${index}`, []);

  // Fixed row height on a uniform grid — gives FlatList the layout up front instead of
  // waiting on a native measurement pass for the freshly-swapped data, which otherwise
  // reads as the category tab having no effect for a moment.
  const getItemLayout = useCallback(
    (_data: ArrayLike<EmojiEntry> | null | undefined, index: number) => ({
      length: ITEM_HEIGHT,
      offset: ITEM_HEIGHT * Math.floor(index / numColumns),
      index,
    }),
    [numColumns]
  );

  return (
    <View
      className={`bg-zinc-900 ${docked ? 'flex-1' : 'overflow-hidden rounded-xl border border-zinc-800'}`}
      style={docked ? undefined : { width: 300, height: 320 }}
    >
      {/* Same markup/classNames as GifPicker.tsx's search row on purpose — it used to be a
          taller bordered card with an inner pill, visibly bigger than GifPicker's search
          box despite sitting right next to it when switching between the two. */}
      <View className="relative mx-4 mt-4 mb-3 justify-center">
        <View className="absolute left-3 z-10">
          <Search size={16} color="#71717a" />
        </View>
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder={strings.searchEmoji}
          placeholderTextColor="#71717a"
          className="rounded-lg border border-zinc-800 bg-zinc-950 py-2 pl-10 pr-4 text-sm text-zinc-200"
        />
      </View>

      {!search.trim() && (
        <View className="flex-row border-b border-zinc-800 bg-zinc-900">
          {CATEGORIES.map((category, index) => {
            const Icon = CATEGORY_ICONS[category.title] ?? Smile;
            const active = index === activeCategory;
            return (
              <Pressable
                key={category.title}
                onPress={() => setActiveCategory(index)}
                className={`flex-1 items-center py-2 ${active ? 'border-b-2 border-emerald-500' : ''}`}
              >
                <Icon size={16} color={active ? '#10b981' : '#71717a'} />
              </Pressable>
            );
          })}
        </View>
      )}

      <FlatList
        key={numColumns}
        ref={listRef}
        data={results}
        keyExtractor={keyExtractor}
        numColumns={numColumns}
        getItemLayout={getItemLayout}
        initialNumToRender={numColumns * 4}
        maxToRenderPerBatch={numColumns * 3}
        windowSize={5}
        className="flex-1 bg-zinc-900"
        contentContainerStyle={{ padding: 6 }}
        renderItem={renderItem}
      />
    </View>
  );
}
