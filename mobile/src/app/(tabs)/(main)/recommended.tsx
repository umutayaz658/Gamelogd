import { ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Gamepad2,
  Gem,
  Link as LinkIcon,
  TrendingUp,
  Users,
} from 'lucide-react-native';

import { Image } from '@/components/ui/Image';
import SelectPickerModal, { SelectOption } from '@/components/ui/SelectPickerModal';
import GameCarousel from '@/components/discovery/GameCarousel';
import api from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { useBottomInset } from '@/context/BottomInsetContext';
import { useHideOnScroll } from '@/lib/hooks/useHideOnScroll';
import { getImageUrl } from '@/lib/utils';
import { strings } from '@/lib/strings';

interface GameItem {
  id: number;
  title: string;
  cover_image: string | null;
  friend_username?: string;
  entry_count?: number;
  avg_rating?: number;
  release_date?: string;
}

// Full genre taxonomy the backend's recommended-games endpoint understands (mirrors
// frontend/src/app/[username]/recommended/page.tsx's own GENRE_OPTIONS/translation_map)
// — values sent to the API, not translated UI copy, so hardcoded here same as web.
const GENRE_OPTIONS = [
  'Action', 'Adventure', 'RPG', 'Strategy', 'Simulation', 'Sports',
  'Racing', 'Massively Multiplayer', 'Casual', 'Indie', 'Early Access', 'Free To Play',
];

const GENRE_SELECT_OPTIONS: SelectOption[] = [
  { value: 'all', label: strings.all },
  ...GENRE_OPTIONS.map((g) => ({ value: g, label: g })),
];

const YEAR_SELECT_OPTIONS: SelectOption[] = [
  { value: 'All', label: strings.allYears },
  { value: '?-2000', label: '?-2000' },
  { value: '2000-2010', label: '2000-2010' },
  { value: '2010-2020', label: '2010-2020' },
  { value: '2020-?', label: '2020-?' },
];

// Web's FilterDropdown trigger has no leading icon for these two filters (unlike the
// Game Library screen's Status/Platform triggers, which do) — kept icon-less here to
// match, rather than reusing that screen's own icon-mandatory FilterTrigger.
function FilterTrigger({ label, isAccented, onPress }: { label: string; isAccented: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      className={`flex-row items-center gap-2 rounded-xl border px-4 py-2.5 ${
        isAccented ? 'border-zinc-700 bg-zinc-800' : 'border-zinc-800 bg-zinc-950'
      }`}
    >
      <Text className={`text-sm font-medium ${isAccented ? 'text-emerald-500' : 'text-zinc-400'}`}>{label}</Text>
      <ChevronDown size={16} color={isAccented ? '#ffffff' : '#a1a1aa'} />
    </Pressable>
  );
}

const TrendingGridCard = ({ game }: { game: GameItem }) => (
  <Pressable
    onPress={() => router.push(`/games/${game.id}` as never)}
    style={{ width: '48%', aspectRatio: 3 / 4 }}
    className="overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900"
  >
    {game.cover_image ? (
      <Image source={{ uri: getImageUrl(game.cover_image) }} style={{ flex: 1 }} contentFit="cover" />
    ) : (
      <View className="flex-1 items-center justify-center">
        <Gamepad2 size={32} color="#52525b" />
      </View>
    )}
    <View className="absolute inset-x-0 bottom-0 p-3">
      <Text numberOfLines={2} className="text-sm font-bold text-white">
        {game.title}
      </Text>
      {game.entry_count != null && (
        <Text className="mt-0.5 text-xs text-zinc-400">
          {strings.playersLoggedThis.replace('{count}', String(game.entry_count))}
        </Text>
      )}
    </View>
  </Pressable>
);

// Trending/Friends Playing/Hidden Gems — pages through 5 at a time (mirrors web's own
// mobile-view paging, see page.tsx's DiscoverySection — desktop's static top-3 list has
// no mobile equivalent needed here since this screen only ever renders the mobile view).
function DiscoverySection({
  title,
  icon,
  items,
  emptyMessage,
  renderSubtitle,
}: {
  title: string;
  icon: ReactNode;
  items: GameItem[];
  emptyMessage: string;
  renderSubtitle: (game: GameItem) => string;
}) {
  const [page, setPage] = useState(0);
  const PER_PAGE = 5;
  const totalPages = Math.ceil(items.length / PER_PAGE);

  const [prevItems, setPrevItems] = useState(items);
  if (items !== prevItems) {
    setPrevItems(items);
    setPage(0);
  }

  const visible = items.slice(page * PER_PAGE, (page + 1) * PER_PAGE);

  return (
    <View className="rounded-2xl border border-zinc-800/50 bg-zinc-900 p-5">
      <View className="mb-4 flex-row items-center justify-between">
        <View className="flex-row items-center gap-2">
          {icon}
          <Text className="text-base font-bold text-white">{title}</Text>
        </View>
        {totalPages > 1 && (
          <View className="flex-row items-center gap-1 border-l border-zinc-700/50 pl-2">
            <Pressable onPress={() => setPage((p) => (p - 1 + totalPages) % totalPages)} hitSlop={8} className="rounded-full p-1">
              <ChevronLeft size={16} color="#a1a1aa" />
            </Pressable>
            <Pressable onPress={() => setPage((p) => (p + 1) % totalPages)} hitSlop={8} className="rounded-full p-1">
              <ChevronRight size={16} color="#a1a1aa" />
            </Pressable>
          </View>
        )}
      </View>
      {items.length > 0 ? (
        <View className="gap-1">
          {visible.map((game) => (
            <Pressable
              key={game.id}
              onPress={() => router.push(`/games/${game.id}` as never)}
              className="flex-row items-center gap-3 rounded-lg p-2 active:bg-zinc-800"
            >
              <View className="h-14 w-10 overflow-hidden rounded bg-zinc-800">
                {game.cover_image && <Image source={{ uri: getImageUrl(game.cover_image) }} style={{ flex: 1 }} contentFit="cover" />}
              </View>
              <View className="flex-1">
                {/* Web's `accentClass` on this title is `group-hover:text-X-400` only — a
                    desktop mouse-hover state that never applies on a touchscreen, so its
                    actual resting color (what mobile should match) is just plain white. */}
                <Text numberOfLines={1} className="text-sm font-semibold text-white">
                  {game.title}
                </Text>
                <Text numberOfLines={1} className="text-xs text-zinc-500">
                  {renderSubtitle(game)}
                </Text>
              </View>
            </Pressable>
          ))}
        </View>
      ) : (
        <View className="h-24 items-center justify-center">
          <Text className="text-center text-sm italic text-zinc-500">{emptyMessage}</Text>
        </View>
      )}
    </View>
  );
}

// Port of frontend/src/app/[username]/recommended/page.tsx (Faz 4 Grup F) — reached via
// the bottom tab bar's own `/recommended` tab (a static route, not `/<username>/recommended`
// the way web reaches it from a profile sub-link), so no back arrow like web's header has.
// Web's 1-hour localStorage result cache (Faz 4 Grup F decision 9 originally deferred this)
// is now ported too, AsyncStorage standing in for localStorage — same cache key shape
// (`recommended_games_<username>_<tab>`), same 1-hour TTL, same games-only scope (trending/
// hidden gems/friends playing/DNA stay uncached, matching web). No "legacy cache missing
// cover_image" check (web/page.tsx) — that guards against pre-existing localStorage entries
// from before web's own cover_image fix shipped; this cache never existed before, so there's
// nothing legacy to guard against.
export default function RecommendedScreen() {
  const { user } = useAuth();
  const bottomInset = useBottomInset();
  const onScroll = useHideOnScroll();
  const username = user?.username;
  const hasPlatformLinked = !!user?.steam_id || !!user?.xbox_gamertag;

  const [trending, setTrending] = useState<GameItem[]>([]);
  const [hiddenGems, setHiddenGems] = useState<GameItem[]>([]);
  const [friendsPlaying, setFriendsPlaying] = useState<GameItem[]>([]);
  const [hasDnaData, setHasDnaData] = useState(false);

  const [games, setGames] = useState<GameItem[]>([]);
  const [activeTab, setActiveTab] = useState('all');
  const [selectedYear, setSelectedYear] = useState('All');
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [activePicker, setActivePicker] = useState<'genre' | 'year' | null>(null);

  // Always-fetched discovery sections (trending/hidden gems) + the platform-gated ones
  // (Game DNA/friends playing) — deferred via setTimeout, same precedent as explore.tsx/
  // bookmarks.tsx: the request bodies below ultimately call setState, which the
  // set-state-in-effect lint rule flags if reachable straight from the effect body.
  useEffect(() => {
    const timeout = setTimeout(async () => {
      try {
        const [trendingRes, hiddenGemsRes] = await Promise.all([
          api.get<GameItem[]>('/games/trending/'),
          api.get<GameItem[]>('/games/hidden-gems/'),
        ]);
        setTrending(trendingRes.data);
        setHiddenGems(hiddenGemsRes.data);

        if (hasPlatformLinked && username) {
          const [dnaRes, friendsRes] = await Promise.all([
            api.get<{ genres: unknown[] }>(`/users/${username}/game-dna/`),
            api.get<GameItem[]>(`/users/${username}/friends-playing/`),
          ]);
          setHasDnaData(dnaRes.data.genres.length > 0);
          setFriendsPlaying(friendsRes.data);
        }
      } catch (err) {
        console.error('Failed to fetch discovery sections:', err);
      }
    }, 0);
    return () => clearTimeout(timeout);
  }, [username, hasPlatformLinked]);

  const fetchRecommended = useCallback(
    async (forceRefresh = false) => {
      if (!username || !hasPlatformLinked) {
        setLoading(false);
        return;
      }

      const cacheKey = `recommended_games_${username}_${activeTab}`;

      if (!forceRefresh) {
        try {
          const cached = await AsyncStorage.getItem(cacheKey);
          if (cached) {
            const parsed = JSON.parse(cached) as { timestamp?: number; games?: GameItem[] };
            const isExpired = Date.now() - (parsed.timestamp || 0) > 1000 * 60 * 60; // 1 hour, mirrors web
            if (!isExpired && parsed.games && parsed.games.length > 0) {
              setGames(parsed.games);
              // Artificial delay to show the loading state smoothly, mirrors web exactly.
              setLoading(true);
              setTimeout(() => setLoading(false), 500);
              return;
            }
          }
        } catch (err) {
          console.error('Failed to read cached recommended games:', err);
        }
      }

      if (forceRefresh) setIsRefreshing(true);
      try {
        const params: Record<string, string | number> = {};
        if (activeTab !== 'all') params.genre = activeTab;
        if (forceRefresh) params.refresh = 1;
        const { data } = await api.get<GameItem[]>(`/users/${username}/recommended-games/`, { params });
        setGames(data);
        await AsyncStorage.setItem(cacheKey, JSON.stringify({ timestamp: Date.now(), games: data }));
      } catch (err) {
        console.error('Failed to fetch recommended games:', err);
      } finally {
        setLoading(false);
        setIsRefreshing(false);
      }
    },
    [username, hasPlatformLinked, activeTab]
  );

  useEffect(() => {
    const timeout = setTimeout(() => fetchRecommended(false), 0);
    return () => clearTimeout(timeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [username, hasPlatformLinked, activeTab]);

  const filteredGames = useMemo(
    () =>
      games.filter((game) => {
        if (selectedYear === 'All') return true;
        const yearStr = game.release_date ? game.release_date.split('-')[0] : null;
        if (!yearStr) return false;
        const year = parseInt(yearStr, 10);
        if (selectedYear === '?-2000' && year >= 2000) return false;
        if (selectedYear === '2000-2010' && (year < 2000 || year >= 2010)) return false;
        if (selectedYear === '2010-2020' && (year < 2010 || year >= 2020)) return false;
        if (selectedYear === '2020-?' && year < 2020) return false;
        return true;
      }),
    [games, selectedYear]
  );

  return (
    <ScrollView
      className="bg-zinc-950"
      contentContainerStyle={{ padding: 16, paddingBottom: bottomInset + 16 }}
      onScroll={onScroll}
      scrollEventThrottle={16}
    >
      <Text className="mb-6 text-2xl font-bold text-white">{strings.recommendedForYou}</Text>

      {!hasPlatformLinked ? (
        <>
          <View className="overflow-hidden rounded-3xl border border-amber-500/20 bg-zinc-900/80 p-8">
            <View className="items-center">
              <View className="mb-6 rounded-full bg-amber-500/10 p-5">
                <LinkIcon size={40} color="#fbbf24" />
              </View>
              <Text className="mb-3 text-center text-xl font-bold text-white">{strings.noPlatformConnectedHeader}</Text>
              <Text className="mb-2 text-center leading-relaxed text-zinc-400">{strings.noPlatformConnectedDesc}</Text>
              <Text className="mb-6 text-center text-sm text-zinc-500">{strings.noPlatformConnectedDescSub}</Text>
              {/* Settings (platform-connect) is a Faz 7 screen — not built yet, same
                  "render faithfully, wire later" treatment as other not-yet-built
                  destinations (e.g. CurrentlyPlayingWidget's own connect-Steam row). */}
              <Pressable className="flex-row items-center gap-2 rounded-xl border border-amber-500/20 bg-amber-500/10 px-6 py-3">
                <LinkIcon size={18} color="#fbbf24" />
                <Text className="text-sm font-semibold text-amber-400">{strings.linkPlatform}</Text>
              </Pressable>
            </View>
          </View>

          {trending.length > 0 && (
            <View className="mt-8 rounded-2xl border border-zinc-800/50 bg-zinc-900 p-5">
              <View className="mb-5 flex-row items-center gap-2">
                <TrendingUp size={22} color="#fbbf24" />
                <Text className="text-lg font-bold text-white">{strings.trendingOnGamelogd}</Text>
              </View>
              <View className="flex-row flex-wrap gap-3">
                {trending.slice(0, 10).map((game) => (
                  <TrendingGridCard key={game.id} game={game} />
                ))}
              </View>
            </View>
          )}
        </>
      ) : (
        <View className="gap-6">
          {hasDnaData && (
            <View className="flex-row items-center gap-3">
              <FilterTrigger
                label={activeTab === 'all' ? strings.all : activeTab}
                isAccented={activeTab !== 'all'}
                onPress={() => setActivePicker('genre')}
              />
              <FilterTrigger
                label={selectedYear === 'All' ? strings.allYears : selectedYear}
                isAccented={selectedYear !== 'All'}
                onPress={() => setActivePicker('year')}
              />
            </View>
          )}

          <GameCarousel
            title={activeTab === 'all' ? strings.topPicks : strings.genreShowcase.replace('{genre}', activeTab)}
            games={filteredGames}
            loading={loading}
            loadingLabel={strings.loadingShowcase}
            emptyLabel={strings.noRecommendationsFound}
            onRefresh={() => fetchRecommended(true)}
            isRefreshing={isRefreshing}
          />

          <View className="gap-6 border-t border-zinc-800/50 pt-6">
            <DiscoverySection
              title={strings.trendingOnGamelogd}
              icon={<TrendingUp size={18} color="#fbbf24" />}
              items={trending}
              emptyMessage={strings.noTrendingData}
              renderSubtitle={(game) => strings.playersLoggedThis.replace('{count}', String(game.entry_count ?? 0))}
            />
            <DiscoverySection
              title={strings.loggedByFriends}
              icon={<Users size={18} color="#34d399" />}
              items={friendsPlaying}
              emptyMessage={strings.noFriendsLogged}
              renderSubtitle={(game) => strings.loggedByFriend.replace('{username}', game.friend_username ?? '')}
            />
            <DiscoverySection
              title={strings.hiddenGems}
              icon={<Gem size={18} color="#c084fc" />}
              items={hiddenGems}
              emptyMessage={strings.noHiddenGems}
              renderSubtitle={(game) => `${strings.avgRating}: ${game.avg_rating?.toFixed(1) ?? 'N/A'}`}
            />
          </View>
        </View>
      )}

      <SelectPickerModal
        visible={activePicker === 'genre'}
        onClose={() => setActivePicker(null)}
        title={strings.genres}
        options={GENRE_SELECT_OPTIONS}
        value={activeTab}
        onSelect={setActiveTab}
      />
      <SelectPickerModal
        visible={activePicker === 'year'}
        onClose={() => setActivePicker(null)}
        title={strings.year}
        options={YEAR_SELECT_OPTIONS}
        value={selectedYear}
        onSelect={setSelectedYear}
      />
    </ScrollView>
  );
}
