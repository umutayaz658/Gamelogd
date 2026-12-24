import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { ChevronDown, Newspaper, Search, X } from 'lucide-react-native';

import api from '@/lib/api';
import { getCompactPageNumbers } from '@/lib/pagination';
import { smoothScrollToOffset } from '@/lib/smoothScroll';
import { useBottomInset } from '@/context/BottomInsetContext';
import { useHideOnScroll } from '@/lib/hooks/useHideOnScroll';
import { strings } from '@/lib/strings';
import type { NewsItem } from '@/types';
import NewsHeroCard from '@/components/news/NewsHeroCard';
import NewsListRow from '@/components/news/NewsListRow';
import SelectPickerModal, { SelectOption } from '@/components/ui/SelectPickerModal';

interface NewsListResponse {
  results: NewsItem[];
  count: number;
}

const PAGE_SIZE = 20;
// NewsListRow's own height: h-24 (96dp) image + p-3 (12dp) padding top/bottom = 120dp;
// its own content never exceeds that (image is the tallest child). Separator below is
// its own h-3 (12dp). Feeding this to getItemLayout lets FlatList jump straight to a
// scrollToOffset target without first having to incrementally render/measure every row
// in between — without it, the fast programmatic scroll on page change had to mount a
// page's worth of rows (each with its own image) as it swept past them, which is what
// the brief stutters partway through that motion were.
const NEWS_ROW_HEIGHT = 120;
const NEWS_ROW_SEPARATOR_HEIGHT = 12;

const CATEGORIES: SelectOption[] = [
  { value: 'all', label: strings.catAllNews },
  { value: 'invest', label: strings.catIndustryInvest },
  { value: 'devs', label: strings.catDevelopment },
  { value: 'hardware', label: strings.catHardware },
  { value: 'general', label: strings.catGeneral },
];

const SORT_OPTIONS: SelectOption[] = [
  { value: 'newest', label: strings.newestFirst },
  { value: 'oldest', label: strings.oldestFirst },
];

type Ordering = 'newest' | 'oldest';

// Port of frontend/src/app/news/NewsListClient.tsx (Faz 6 Grup F) — real numbered
// pagination matching web's own mobile view exactly (an earlier version of this screen
// used FlatList's infinite-scroll virtualization instead and treated that as equivalent
// to web's pagination — it isn't: web's News list shows the same Prev/page-pills/Next
// control at every width, same correction as the Developer page). Hero cards are a
// separate, independent top-3 request (same reasoning as web: mixing a 3-item "page"
// into the 20-item grid's offset math caused duplicate/skipped articles there).
export default function NewsScreen() {
  const bottomInset = useBottomInset();
  const onHideOnScroll = useHideOnScroll();

  const [news, setNews] = useState<NewsItem[]>([]);
  const [heroNews, setHeroNews] = useState<NewsItem[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedCategories, setSelectedCategories] = useState<string[]>(['all']);
  const [ordering, setOrdering] = useState<Ordering>('newest');
  const [sortVisible, setSortVisible] = useState(false);

  // Smooth-scrolls the filter block back into view on page change — port of web's
  // smoothScrollTo(filterRef), including its duration/easing (700ms easeInOutQuad). A
  // plain requestAnimationFrame loop (smoothScrollToOffset), not a Reanimated
  // useAnimatedScrollHandler+useAnimatedReaction+scrollTo chain — that reacted to EVERY
  // change of the shared scroll value, including the ones the scroll handler itself
  // writes during a normal manual drag, so every manual scroll frame was ALSO fighting
  // itself with a redundant imperative scrollTo call, which is what made manual
  // scrolling feel stuck/heavy. `scrollOffsetRef` is plain, passive tracking only (same
  // pattern as the dashboard screens' keyboard-focus-scroll) — it never drives anything
  // on its own, only read at the moment a page change triggers the scroll.
  // `filterRowOffset` is NOT captured only once — it's updated on every onLayout, since
  // the hero cards arrive from their own separate, slightly later request and push this
  // row down once they render; a stale pre-hero offset was scrolling all the way to the
  // very top of the page instead of to this row.
  const listRef = useRef<FlatList>(null);
  const scrollOffsetRef = useRef(0);
  const [filterRowOffset, setFilterRowOffset] = useState(0);
  const isFirstPageRef = useRef(true);

  // Unlike the Developer page (client-side slice of already-loaded data, so the new
  // page's items render in the very same commit `currentPage` changes in), News fetches
  // each page from the server, so there's an unavoidable gap between "page changed" and
  // "new data is actually here". Earlier attempts got this wrong in every direction:
  // waiting for the fetch before starting the scroll at all felt like a sluggish pause;
  // clearing `news` immediately made the list visibly flash empty on every tap; starting
  // the scroll immediately and snapping straight to the target the moment the fetch
  // resolved avoided both of those, but on a fast/local connection the fetch typically
  // resolves well inside the 700ms animation, so the snap cut the easing short and read
  // as an abrupt jump instead of smooth. The fix: gate applying the fetched data on
  // BOTH the fetch having resolved AND the animation having genuinely finished playing
  // (`scrollAnimDoneRef`, flipped by `onComplete` below) — whichever is later. That way
  // the swap never happens mid-flight (no jerk) and the easing is never cut short (no
  // abrupt jump); on a slow connection it's exactly as fast as the network allows, same
  // as the "wait for the fetch" version, but on a fast one it still takes the full,
  // smooth 700ms rather than finishing early.
  const cancelScrollRef = useRef<(() => void) | null>(null);
  const scrollAnimDoneRef = useRef(true);
  const pendingNewsRef = useRef<{ results: NewsItem[]; count: number } | null>(null);
  // `setIsLoading(false)` lives in here too, not in fetchNews's own `finally` — that ran
  // the moment the fetch resolved regardless of the gate, which on a fast connection is
  // squarely in the middle of the still-playing scroll animation. Any state update there
  // forces a re-render competing with the rAF loop for the JS thread right then, which is
  // what read as the scroll "catching" partway through (a second one, separate from the
  // one the final data-commit re-render below already causes) — gating it the same way
  // means every state change this page-transition needs happens in the ONE re-render
  // that was already unavoidable, not spread across extra ones mid-flight.
  const commitPendingNews = () => {
    if (!scrollAnimDoneRef.current || !pendingNewsRef.current) return;
    const { results, count } = pendingNewsRef.current;
    pendingNewsRef.current = null;
    setNews(results);
    setTotalCount(count);
    setIsLoading(false);
  };

  useEffect(() => {
    if (isFirstPageRef.current) {
      isFirstPageRef.current = false;
      return;
    }
    cancelScrollRef.current?.();
    scrollAnimDoneRef.current = false;
    cancelScrollRef.current = smoothScrollToOffset(listRef, scrollOffsetRef.current, Math.max(0, filterRowOffset - 12), 700, () => {
      scrollAnimDoneRef.current = true;
      commitPendingNews();
    });
  }, [currentPage, filterRowOffset]);

  useEffect(() => {
    const timeout = setTimeout(() => setDebouncedSearch(searchQuery.trim()), 500);
    return () => clearTimeout(timeout);
  }, [searchQuery]);

  const fetchNews = useCallback(async (pageNum: number, categories: string[], order: Ordering, search: string) => {
    setIsLoading(true);
    try {
      const params: Record<string, string | number> = {
        page: pageNum,
        page_size: PAGE_SIZE,
        category: categories.includes('all') ? 'all' : categories.join(','),
        ordering: order === 'newest' ? '-pub_date' : 'pub_date',
      };
      if (search) params.search = search;
      const { data } = await api.get<NewsListResponse>('/news/', { params });
      pendingNewsRef.current = { results: data.results ?? [], count: data.count ?? 0 };
      commitPendingNews();
    } catch {
      pendingNewsRef.current = null;
      setNews([]);
      setTotalCount(0);
      setIsLoading(false);
    }
  }, []);

  const fetchHero = useCallback(async (categories: string[], order: Ordering) => {
    try {
      const params: Record<string, string | number> = {
        page: 1,
        page_size: 3,
        category: categories.includes('all') ? 'all' : categories.join(','),
        ordering: order === 'newest' ? '-pub_date' : 'pub_date',
      };
      const { data } = await api.get<NewsListResponse>('/news/', { params });
      setHeroNews(data.results ?? []);
    } catch {
      setHeroNews([]);
    }
  }, []);

  // Reset to page 1 synchronously when filter/sort/search changes — adjust-state-during-
  // render (same pattern as Explore.tsx's resetKey), not an effect, since this is a pure
  // derivation of those inputs rather than a side effect to synchronize.
  const resetKey = `${selectedCategories.join(',')}:${ordering}:${debouncedSearch}`;
  const [prevResetKey, setPrevResetKey] = useState(resetKey);
  if (resetKey !== prevResetKey) {
    setPrevResetKey(resetKey);
    if (currentPage !== 1) setCurrentPage(1);
  }

  useEffect(() => {
    const timeout = setTimeout(() => fetchNews(currentPage, selectedCategories, ordering, debouncedSearch), 0);
    return () => clearTimeout(timeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPage, selectedCategories, ordering, debouncedSearch]);

  useEffect(() => {
    const timeout = setTimeout(() => fetchHero(selectedCategories, ordering), 0);
    return () => clearTimeout(timeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCategories, ordering]);

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const pageNumbers = useMemo(() => getCompactPageNumbers(currentPage, totalPages), [currentPage, totalPages]);

  const handleCategoryClick = (catId: string) => {
    if (catId === 'all') {
      setSelectedCategories(['all']);
      return;
    }
    let next = selectedCategories.filter((c) => c !== 'all');
    next = next.includes(catId) ? next.filter((c) => c !== catId) : [...next, catId];
    setSelectedCategories(next.length === 0 ? ['all'] : next);
  };

  const renderItem = useCallback(({ item }: { item: NewsItem }) => <NewsListRow item={item} />, []);

  const header = useMemo(
    () => (
      <>
        <View className="mb-4 flex-row items-center gap-2">
          <Newspaper size={24} color="#10b981" />
          <Text className="text-2xl font-bold text-white">{strings.gameNews}</Text>
        </View>

        {heroNews.length > 0 && (
          <View className="mb-6 gap-3">
            <NewsHeroCard item={heroNews[0]} height={224} main />
            {heroNews.length > 1 && (
              <View className="flex-row gap-3">
                {heroNews.slice(1, 3).map((item) => (
                  <View key={item.id} className="flex-1">
                    <NewsHeroCard item={item} height={128} />
                  </View>
                ))}
              </View>
            )}
          </View>
        )}

        <View
          className="mb-3 flex-row items-center gap-2"
          onLayout={(e) => setFilterRowOffset(e.nativeEvent.layout.y)}
        >
          <View className="flex-1 flex-row items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-900 px-3">
            <Search size={14} color="#71717a" />
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder={strings.searchNewsPlaceholder}
              placeholderTextColor="#71717a"
              className="flex-1 py-2.5 text-sm text-white"
            />
            {!!searchQuery && (
              <Pressable onPress={() => setSearchQuery('')} hitSlop={8}>
                <X size={14} color="#71717a" />
              </Pressable>
            )}
          </View>
          <Pressable
            onPress={() => setSortVisible(true)}
            className="flex-row items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5"
          >
            <Text className="text-sm font-medium text-zinc-400">{SORT_OPTIONS.find((o) => o.value === ordering)?.label}</Text>
            <ChevronDown size={14} color="#71717a" />
          </Pressable>
        </View>

        <View className="mb-4 border-b border-zinc-800 pb-4">
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            className="-mx-4"
            contentContainerStyle={{ flexDirection: 'row', gap: 8, paddingHorizontal: 16 }}
          >
            {CATEGORIES.map((cat) => {
              const isSelected = cat.value === 'all' ? selectedCategories.includes('all') : selectedCategories.includes(cat.value);
              return (
                <Pressable
                  key={cat.value}
                  onPress={() => handleCategoryClick(cat.value)}
                  className={`rounded-full px-4 py-2 ${isSelected ? 'bg-emerald-500' : 'bg-zinc-900'}`}
                >
                  <Text className={`text-sm font-medium ${isSelected ? 'font-bold text-black' : 'text-zinc-400'}`}>{cat.label}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      </>
    ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [heroNews, searchQuery, ordering, selectedCategories]
  );

  const footer = useMemo(() => {
    if (totalPages <= 1) return undefined;
    return (
      <View className="mt-4 flex-row items-center justify-between gap-2" style={{ paddingBottom: bottomInset + 16 }}>
        <Pressable
          onPress={() => setCurrentPage((p) => Math.max(1, p - 1))}
          disabled={currentPage === 1}
          className={`flex-shrink-0 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 ${currentPage === 1 ? 'opacity-50' : ''}`}
        >
          <Text className="text-sm font-medium text-zinc-300">{strings.previous}</Text>
        </Pressable>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          className="flex-1"
          contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', alignItems: 'center', gap: 6 }}
        >
          {pageNumbers.map((page, idx) =>
            typeof page === 'number' ? (
              <Pressable
                key={`page-${page}`}
                onPress={() => setCurrentPage(page)}
                className={`h-9 w-9 items-center justify-center rounded-lg ${
                  currentPage === page ? 'bg-emerald-500' : 'border border-zinc-800 bg-zinc-900'
                }`}
              >
                <Text className={`text-sm font-medium ${currentPage === page ? 'font-bold text-black' : 'text-zinc-400'}`}>{page}</Text>
              </Pressable>
            ) : (
              <View key={`ellipsis-${idx}`} className="h-9 w-9 items-center justify-center">
                <Text className="text-sm text-zinc-500">{page}</Text>
              </View>
            )
          )}
        </ScrollView>

        <Pressable
          onPress={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
          disabled={currentPage === totalPages}
          className={`flex-shrink-0 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 ${currentPage === totalPages ? 'opacity-50' : ''}`}
        >
          <Text className="text-sm font-medium text-zinc-300">{strings.next}</Text>
        </Pressable>
      </View>
    );
  }, [totalPages, currentPage, pageNumbers, bottomInset]);

  const empty = isLoading ? (
    <View className="items-center py-12">
      <ActivityIndicator size="small" color="#10b981" />
    </View>
  ) : (
    <View className="items-center rounded-2xl border border-dashed border-zinc-800/50 bg-zinc-900/30 py-16">
      <Newspaper size={32} color="#71717a" />
      <Text className="mt-3 text-sm font-bold text-zinc-300">{strings.noNewsFound}</Text>
    </View>
  );

  return (
    <>
      <FlatList
        ref={listRef}
        onScroll={(e) => {
          scrollOffsetRef.current = e.nativeEvent.contentOffset.y;
          onHideOnScroll(e);
        }}
        scrollEventThrottle={16}
        data={news}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderItem}
        getItemLayout={(_, index) => ({
          length: NEWS_ROW_HEIGHT,
          offset: (NEWS_ROW_HEIGHT + NEWS_ROW_SEPARATOR_HEIGHT) * index,
          index,
        })}
        ListHeaderComponent={header}
        ListFooterComponent={footer}
        ListEmptyComponent={empty}
        ItemSeparatorComponent={() => <View className="h-3" />}
        contentContainerStyle={{ padding: 16, paddingBottom: totalPages > 1 ? 0 : bottomInset + 16 }}
        className="bg-zinc-950"
      />

      <SelectPickerModal
        visible={sortVisible}
        onClose={() => setSortVisible(false)}
        title={strings.sortBy}
        options={SORT_OPTIONS}
        value={ordering}
        onSelect={(v) => setOrdering(v as Ordering)}
      />
    </>
  );
}
