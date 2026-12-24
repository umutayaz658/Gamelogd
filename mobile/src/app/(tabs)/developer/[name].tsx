import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, ScrollView, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import useSWR from 'swr';
import { Building2, ChevronDown, Gamepad2, Search } from 'lucide-react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { fetcher } from '@/lib/api';
import { getCompactPageNumbers } from '@/lib/pagination';
import { smoothScrollToOffset } from '@/lib/smoothScroll';
import { useBottomInset } from '@/context/BottomInsetContext';
import { useHideOnScroll } from '@/lib/hooks/useHideOnScroll';
import { strings } from '@/lib/strings';
import type { CompanyGame, CompanyInfo } from '@/types';
import DeveloperHero from '@/components/developer/DeveloperHero';
import CompanyGameRow from '@/components/developer/CompanyGameRow';
import SelectPickerModal, { SelectOption } from '@/components/ui/SelectPickerModal';

const GRID_PADDING = 16;
const GRID_GAP = 12;
const GAMES_PER_PAGE = 20;
const COLLAPSE_DURATION = 250;

type RoleFilter = 'all' | 'developer' | 'publisher';
type SortBy = 'date' | 'rating';

const ROLE_FILTER_OPTIONS: SelectOption[] = [
  { value: 'all', label: strings.all },
  { value: 'developer', label: strings.developedLabel },
  { value: 'publisher', label: strings.publishedLabel },
];

const SORT_OPTIONS: SelectOption[] = [
  { value: 'date', label: strings.newestFirst },
  { value: 'rating', label: strings.highestRated },
];

// Port of frontend/src/app/developer/[name]/DeveloperDetailClient.tsx (Faz 6 Grup E) —
// an IGDB company/studio proxy, fully independent of Gamelogd's own Organisation model
// (plan decision 6): no follow/team/posts here, just company info + its game list. The
// one-shot `/games/company-games/` fetch is unpaginated (decision 6, same as web), but
// web's own GAMES_PER_PAGE=20 numbered client-side pagination IS ported exactly (an
// earlier version of this screen used FlatList's own virtualization instead and treated
// that as equivalent to web's pagination — it isn't: web's own mobile view shows the same
// numbered Prev/page-pills/Next control, this corrects that). No back button, same as
// games/[id].tsx — the OS/gesture back is this app's only affordance for every pushed
// detail screen, web has no button either.
export default function DeveloperDetailScreen() {
  const { name } = useLocalSearchParams<{ name: string }>();
  const companyName = name ? decodeURIComponent(name) : '';
  const bottomInset = useBottomInset();
  const onHideOnScroll = useHideOnScroll();
  const { width: windowWidth } = useWindowDimensions();

  const { data: company, isLoading: companyLoading, error: companyError } = useSWR<CompanyInfo>(
    companyName ? `/games/company-info/?name=${encodeURIComponent(companyName)}` : null,
    fetcher
  );
  const { data: gamesData, isLoading: gamesLoading } = useSWR<CompanyGame[]>(
    companyName ? `/games/company-games/?name=${encodeURIComponent(companyName)}` : null,
    fetcher
  );
  const games = useMemo(() => gamesData ?? [], [gamesData]);

  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortBy>('date');
  const [filterVisible, setFilterVisible] = useState(false);
  const [sortVisible, setSortVisible] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);

  // Smooth-scrolls the games/filter block back into view on page change — port of web's
  // smoothScrollTo(gamesHeaderRef), including its duration/easing (700ms easeInOutQuad).
  // A plain requestAnimationFrame loop (smoothScrollToOffset), not a Reanimated
  // useAnimatedScrollHandler+useAnimatedReaction+scrollTo chain — that reacted to EVERY
  // change of the shared scroll value, including the ones the scroll handler itself
  // writes during a normal manual drag, so every manual scroll frame was ALSO fighting
  // itself with a redundant imperative scrollTo call, which is what made manual
  // scrolling feel stuck/heavy. `scrollOffsetRef` is plain, passive tracking only (same
  // pattern as the dashboard screens' keyboard-focus-scroll) — it never drives anything
  // on its own, only read at the moment a page change triggers the scroll.
  const listRef = useRef<FlatList>(null);
  const scrollOffsetRef = useRef(0);
  const [gamesHeaderOffset, setGamesHeaderOffset] = useState(0);
  const isFirstPageRef = useRef(true);
  useEffect(() => {
    if (isFirstPageRef.current) {
      isFirstPageRef.current = false;
      return;
    }
    smoothScrollToOffset(listRef, scrollOffsetRef.current, Math.max(0, gamesHeaderOffset - 12));
  }, [currentPage, gamesHeaderOffset]);

  // Focusing the search field smoothly expands it to the full row and collapses the
  // Filter/Sort triggers out of the way (mirrors TopHeader's own search-icon expand/
  // collapse) — reverses on blur (closing the keyboard) so the filters reappear. Measured
  // widths bootstrap from each trigger's own first (unconstrained) layout pass; animating
  // an explicit pixel width rather than `flex` since RN's default flexShrink is 0.
  const searchFocusProgress = useSharedValue(0);
  const [filterWidth, setFilterWidth] = useState(0);
  const [sortWidth, setSortWidth] = useState(0);

  const filterCollapseStyle = useAnimatedStyle(() => ({
    width: filterWidth > 0 ? filterWidth * (1 - searchFocusProgress.value) : undefined,
    marginLeft: 8 * (1 - searchFocusProgress.value),
    opacity: 1 - searchFocusProgress.value,
  }));
  const sortCollapseStyle = useAnimatedStyle(() => ({
    width: sortWidth > 0 ? sortWidth * (1 - searchFocusProgress.value) : undefined,
    marginLeft: 8 * (1 - searchFocusProgress.value),
    opacity: 1 - searchFocusProgress.value,
  }));

  const filteredGames = useMemo(() => {
    return games
      .filter((g) => {
        if (roleFilter === 'developer' && !g.is_developer) return false;
        if (roleFilter === 'publisher' && !g.is_publisher) return false;
        if (searchQuery && !g.name.toLowerCase().includes(searchQuery.toLowerCase())) return false;
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'rating') return (b.rating || 0) - (a.rating || 0);
        const dateA = a.release_date ? new Date(a.release_date).getTime() : 0;
        const dateB = b.release_date ? new Date(b.release_date).getTime() : 0;
        return dateB - dateA;
      });
  }, [games, roleFilter, searchQuery, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredGames.length / GAMES_PER_PAGE));

  // Reset to page 1 whenever the filter/search/sort changes — adjust-state-during-render
  // (same pattern as Explore.tsx's resetKey), not an effect, since this is a pure
  // derivation of those inputs rather than a side effect to synchronize.
  const resetKey = `${roleFilter}:${searchQuery}:${sortBy}`;
  const [prevResetKey, setPrevResetKey] = useState(resetKey);
  if (resetKey !== prevResetKey) {
    setPrevResetKey(resetKey);
    if (currentPage !== 1) setCurrentPage(1);
  } else if (currentPage > totalPages) {
    // Clamp defensively if the underlying games list itself shrinks (SWR revalidation)
    // below the current page's range, independent of any filter/search/sort change.
    setCurrentPage(totalPages);
  }

  const pagedGames = useMemo(() => {
    const start = (currentPage - 1) * GAMES_PER_PAGE;
    return filteredGames.slice(start, start + GAMES_PER_PAGE);
  }, [filteredGames, currentPage]);

  const pageNumbers = useMemo(() => getCompactPageNumbers(currentPage, totalPages), [currentPage, totalPages]);

  const cardWidth = (windowWidth - GRID_PADDING * 2 - GRID_GAP) / 2;

  const renderItem = useCallback(
    ({ item }: { item: CompanyGame }) => <CompanyGameRow game={item} width={cardWidth} />,
    [cardWidth]
  );

  const header = useMemo(() => {
    if (!company) return undefined;
    return (
      <View style={{ paddingHorizontal: GRID_PADDING, paddingTop: 16 }}>
        <DeveloperHero company={company} gameCount={games.length} />

        {/* Divider sits below the whole title+filters block (matches web's
            gamesHeaderRef wrapper), not between the title and the filter row. */}
        <View
          className="mb-4 border-b border-zinc-800 pb-4"
          onLayout={(e) => setGamesHeaderOffset(e.nativeEvent.layout.y)}
        >
          <View className="mb-4 flex-row items-center gap-2">
            <Gamepad2 size={20} color="#6366f1" />
            <Text className="text-xl font-bold text-white">{strings.gamesTitle}</Text>
          </View>

          <View className="flex-row items-center">
            <View className="flex-1 flex-row items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-800/80 px-3">
              <Search size={14} color="#a1a1aa" />
              <TextInput
                value={searchQuery}
                onChangeText={setSearchQuery}
                onFocus={() => {
                  searchFocusProgress.value = withTiming(1, { duration: COLLAPSE_DURATION });
                }}
                onBlur={() => {
                  searchFocusProgress.value = withTiming(0, { duration: COLLAPSE_DURATION });
                }}
                placeholder={strings.searchGamesPlaceholder}
                placeholderTextColor="#71717a"
                className="flex-1 py-2.5 text-sm text-white"
              />
            </View>

            <Animated.View style={[filterCollapseStyle, { overflow: 'hidden' }]}>
              <Pressable
                onLayout={(e) => setFilterWidth((w) => w || e.nativeEvent.layout.width)}
                onPress={() => setFilterVisible(true)}
                className={`flex-row items-center gap-1.5 self-start rounded-xl border px-3 py-2.5 ${
                  roleFilter !== 'all' ? 'border-zinc-700 bg-zinc-800' : 'border-zinc-800 bg-zinc-950'
                }`}
              >
                <Text numberOfLines={1} className={`text-sm font-medium ${roleFilter !== 'all' ? 'text-indigo-400' : 'text-zinc-400'}`}>
                  {ROLE_FILTER_OPTIONS.find((o) => o.value === roleFilter)?.label}
                </Text>
                <ChevronDown size={14} color={roleFilter !== 'all' ? '#ffffff' : '#a1a1aa'} />
              </Pressable>
            </Animated.View>

            <Animated.View style={[sortCollapseStyle, { overflow: 'hidden' }]}>
              <Pressable
                onLayout={(e) => setSortWidth((w) => w || e.nativeEvent.layout.width)}
                onPress={() => setSortVisible(true)}
                className="flex-row items-center gap-1.5 self-start rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5"
              >
                <Text numberOfLines={1} className="text-sm font-medium text-zinc-400">
                  {SORT_OPTIONS.find((o) => o.value === sortBy)?.label}
                </Text>
                <ChevronDown size={14} color="#a1a1aa" />
              </Pressable>
            </Animated.View>
          </View>
        </View>

        {gamesLoading && (
          <View className="items-center py-8">
            <ActivityIndicator size="small" color="#6366f1" />
          </View>
        )}
      </View>
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [company, games.length, searchQuery, roleFilter, sortBy, gamesLoading, filterCollapseStyle, sortCollapseStyle]);

  const footer = useMemo(() => {
    if (totalPages <= 1) return undefined;
    return (
      <View className="mt-4 flex-row items-center justify-between gap-2 px-4" style={{ paddingBottom: bottomInset + 16 }}>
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

  if (companyLoading) {
    return (
      <View className="flex-1 items-center justify-center bg-zinc-950">
        <ActivityIndicator size="large" color="#6366f1" />
      </View>
    );
  }

  if (companyError || !company) {
    return (
      <View className="flex-1 items-center justify-center gap-3 bg-zinc-950 p-8">
        <Building2 size={40} color="#71717a" />
        <Text className="text-lg font-bold text-zinc-300">{strings.companyNotFound}</Text>
        <Text className="text-center text-zinc-500">
          {strings.couldNotFindInfoFor} &quot;{companyName}&quot;.
        </Text>
      </View>
    );
  }

  return (
    <View className="flex-1 bg-zinc-950">
      <FlatList
        ref={listRef}
        onScroll={(e) => {
          scrollOffsetRef.current = e.nativeEvent.contentOffset.y;
          onHideOnScroll(e);
        }}
        scrollEventThrottle={16}
        data={pagedGames}
        numColumns={2}
        keyExtractor={(game) => String(game.igdb_id)}
        renderItem={renderItem}
        columnWrapperStyle={{ gap: GRID_GAP, paddingHorizontal: GRID_PADDING }}
        ItemSeparatorComponent={() => <View style={{ height: GRID_GAP }} />}
        ListHeaderComponent={header}
        ListFooterComponent={footer}
        ListEmptyComponent={
          !gamesLoading ? (
            <View className="mx-4 items-center rounded-2xl border border-dashed border-zinc-800/50 bg-zinc-900/50 py-16">
              <Gamepad2 size={36} color="#71717a" />
              <Text className="mb-1 mt-3 text-lg font-bold text-zinc-300">{strings.noGamesFound}</Text>
              <Text className="text-zinc-500">{strings.noGamesMatchFilter}</Text>
            </View>
          ) : undefined
        }
        contentContainerStyle={{ paddingBottom: totalPages > 1 ? 0 : bottomInset + 16 }}
      />

      <SelectPickerModal
        visible={filterVisible}
        onClose={() => setFilterVisible(false)}
        title={strings.filterLabel}
        options={ROLE_FILTER_OPTIONS}
        value={roleFilter}
        onSelect={(v) => setRoleFilter(v as RoleFilter)}
      />
      <SelectPickerModal
        visible={sortVisible}
        onClose={() => setSortVisible(false)}
        title={strings.sortBy}
        options={SORT_OPTIONS}
        value={sortBy}
        onSelect={(v) => setSortBy(v as SortBy)}
      />
    </View>
  );
}
