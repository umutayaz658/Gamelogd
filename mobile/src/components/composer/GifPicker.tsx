import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, Text, TextInput, View } from 'react-native';
import { Search } from 'lucide-react-native';

import { Image } from '@/components/ui/Image';
import { strings } from '@/lib/strings';

interface GiphyGif {
  id: string;
  title: string;
  images: {
    original: { url: string };
    fixed_height_small: { url: string };
  };
}

interface GifPickerProps {
  onSelected: (url: string) => void;
  /** Fills its parent edge-to-edge instead of the default fixed 300x360 floating-popover
   * card — the messaging thread screen docks this flush above the composer like a
   * keyboard (own container provides the height) rather than going through
   * ComposerPopover's floating Modal. */
  docked?: boolean;
  numColumns?: number;
}

// Same Giphy key + endpoints as web's GifPicker.tsx, just read from this project's own
// env-var convention (Faz 3 decision 10) — not a new credential.
const API_KEY = process.env.EXPO_PUBLIC_GIPHY_API_KEY;

// Port of web's GifPicker.tsx — trending by default, debounced search, 3-col square
// grid. Web renders this inline, expanding the composer card; here it floats as a fixed-
// size popover instead (see ComposerPopover.tsx for why), so it gets an explicit size the
// same way EmojiPicker.tsx does rather than stretching to the composer's own width.
export default function GifPicker({ onSelected, docked = false, numColumns = 3 }: GifPickerProps) {
  const [gifs, setGifs] = useState<GiphyGif[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');

  useEffect(() => {
    let isMounted = true;
    const fetchGifs = async () => {
      setLoading(true);
      try {
        const endpoint = search
          ? `https://api.giphy.com/v1/gifs/search?api_key=${API_KEY}&q=${encodeURIComponent(search)}&limit=21&rating=g`
          : `https://api.giphy.com/v1/gifs/trending?api_key=${API_KEY}&limit=21&rating=g`;
        const res = await fetch(endpoint);
        const data = await res.json();
        if (isMounted) setGifs(data.data || []);
      } catch {
        if (isMounted) setGifs([]);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    // Debounce: wait 500ms after typing stops, same as web.
    const timer = setTimeout(fetchGifs, 500);
    return () => {
      isMounted = false;
      clearTimeout(timer);
    };
  }, [search]);

  return (
    <View
      className={`bg-zinc-900 p-4 ${docked ? 'flex-1' : 'overflow-hidden rounded-xl border border-zinc-800'}`}
      style={docked ? undefined : { width: 300, height: 360 }}
    >
      <View className="relative mb-3 justify-center">
        <View className="absolute left-3 z-10">
          <Search size={16} color="#71717a" />
        </View>
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder={strings.searchGifs}
          placeholderTextColor="#71717a"
          className="rounded-lg border border-zinc-800 bg-zinc-950 py-2 pl-10 pr-4 text-sm text-zinc-200"
        />
      </View>

      {loading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="small" color="#10b981" />
        </View>
      ) : (
        <FlatList
          key={numColumns}
          data={gifs}
          keyExtractor={(item) => item.id}
          numColumns={numColumns}
          columnWrapperStyle={{ gap: 8, marginBottom: 8 }}
          className="flex-1"
          renderItem={({ item }) => (
            <Pressable
              onPress={() => onSelected(item.images.original.url)}
              style={{ flex: 1, aspectRatio: 1 }}
              className="overflow-hidden rounded-lg"
            >
              <Image source={{ uri: item.images.fixed_height_small.url }} style={{ flex: 1 }} contentFit="cover" />
            </Pressable>
          )}
        />
      )}

      <Text className="mt-2 text-center text-[10px] text-zinc-600">{strings.poweredByGiphy}</Text>
    </View>
  );
}
