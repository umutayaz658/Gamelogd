import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { Building, FolderKanban, Search, User as UserIcon, X } from 'lucide-react-native';

import { EntityResult, EntitySearchFilter, useEntitySearch } from '@/lib/hooks/useEntitySearch';
import { addRecentEntitySearch, clearRecentEntitySearches, getRecentEntitySearches, RecentEntitySearch } from '@/lib/recentEntitySearches';
import { getImageUrl } from '@/lib/utils';
import { strings } from '@/lib/strings';
import { Image } from '@/components/ui/Image';
import { Organisation, Project, User } from '@/types';

const FILTERS: { key: EntitySearchFilter; label: string; Icon: typeof UserIcon }[] = [
  { key: 'users', label: strings.users, Icon: UserIcon },
  { key: 'organisations', label: strings.organisations, Icon: Building },
  { key: 'projects', label: strings.projects, Icon: FolderKanban },
];

// Mirrors web's SidebarSearch.tsx (Users/Organisations/Projects filter pills, 300ms
// debounce + 3-character threshold, recent-searches-when-short/results-when-long
// dropdown) as a normal-flow section (not an absolute overlay — explore.tsx's own
// header, where this now lives, scrolls away with the rest of the page like everything
// else there, so there's nothing below it that needs to stay visible underneath). Lived
// in AccountDrawer briefly first, mirroring where web happened to put it (its own
// MobileSidebarDrawer) — moved here instead once asked to put it where Explore's own
// icon (now a magnifying glass, both platforms) actually points.
interface EntitySearchProps {
  // Optional — only meaningful when this is hosted inside something that should close
  // on navigation (AccountDrawer, before this moved out of it); explore.tsx has nothing
  // to close, so it just omits this.
  onNavigate?: () => void;
}

function resultToRecent(item: EntityResult, filter: EntitySearchFilter): RecentEntitySearch {
  if (filter === 'organisations') {
    const org = item as Organisation;
    return { id: org.id, type: filter, name: org.name, subtext: `/organisations/${org.slug}`, avatar: org.logo, href: `/organisations/${org.slug}` };
  }
  if (filter === 'projects') {
    const project = item as Project;
    return {
      id: project.id,
      type: filter,
      name: project.title,
      subtext: project.status ? `Status: ${project.status}` : 'Game Project',
      avatar: project.logo,
      href: `/projects/${project.id}`,
    };
  }
  const user = item as User;
  return { id: user.id, type: filter, name: user.real_name || user.username, subtext: `@${user.username}`, avatar: user.avatar ?? null, href: `/${user.username}` };
}

export default function EntitySearch({ onNavigate }: EntitySearchProps) {
  const { query, setQuery, filter, setFilter, results, isLoading } = useEntitySearch();
  const [showResults, setShowResults] = useState(false);
  const [recent, setRecent] = useState<RecentEntitySearch[]>([]);

  useEffect(() => {
    if (showResults) {
      getRecentEntitySearches().then(setRecent);
    }
  }, [showResults]);

  const cleanQuery = query.startsWith('@') ? query.slice(1) : query;
  const isQueryShort = cleanQuery.trim().length < 3;

  const handleClear = () => {
    setQuery('');
    setShowResults(false);
  };

  const handleSelectResult = async (item: EntityResult) => {
    const recentItem = resultToRecent(item, filter);
    await addRecentEntitySearch(recentItem);
    setShowResults(false);
    onNavigate?.();
    router.push(recentItem.href as never);
  };

  const handleSelectRecent = (item: RecentEntitySearch) => {
    setShowResults(false);
    onNavigate?.();
    router.push(item.href as never);
  };

  const handleClearRecent = async () => {
    await clearRecentEntitySearches();
    setRecent([]);
  };

  const renderResultRow = (key: string, name: string, subtext: string, avatar: string | null, onPress: () => void) => (
    <Pressable key={key} onPress={onPress} className="flex-row items-center gap-3 px-4 py-3">
      <Image source={{ uri: getImageUrl(avatar, name) }} className="h-10 w-10 rounded-xl border border-zinc-800 bg-zinc-950" />
      <View className="min-w-0 flex-1">
        <Text numberOfLines={1} className="text-sm font-bold text-white">
          {name}
        </Text>
        <Text numberOfLines={1} className="font-mono text-xs text-zinc-550">
          {subtext}
        </Text>
      </View>
    </Pressable>
  );

  return (
    <View className="mb-4">
      <View className="relative">
        <TextInput
          value={query}
          onChangeText={setQuery}
          onFocus={() => setShowResults(true)}
          placeholder={strings.searchPlaceholder}
          placeholderTextColor="#71717a"
          className="rounded-2xl border border-zinc-800 bg-zinc-900 py-2.5 pl-10 pr-10 text-sm text-zinc-200"
        />
        <Search size={16} color="#71717a" style={{ position: 'absolute', left: 14, top: 11 }} />
        {query.length > 0 && (
          <Pressable onPress={handleClear} style={{ position: 'absolute', right: 12, top: 10 }}>
            <X size={16} color="#71717a" />
          </Pressable>
        )}
      </View>

      {showResults && (
        <View className="mt-2 overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900">
          <View className="flex-row gap-1.5 border-b border-zinc-800/80 p-2.5">
            {FILTERS.map((item) => {
              const active = filter === item.key;
              return (
                <Pressable
                  key={item.key}
                  onPress={() => setFilter(item.key)}
                  className={`flex-row items-center gap-1 rounded-xl px-3 py-1.5 ${
                    active ? 'border border-emerald-500/20 bg-emerald-500/10' : 'border border-zinc-850 bg-zinc-950/50'
                  }`}
                >
                  <item.Icon size={14} color={active ? '#34d399' : '#a1a1aa'} />
                  <Text className={`text-xs font-bold ${active ? 'text-emerald-400' : 'text-zinc-400'}`}>{item.label}</Text>
                </Pressable>
              );
            })}
          </View>

          {isLoading ? (
            <View className="items-center justify-center p-6">
              <ActivityIndicator size="small" color="#71717a" />
            </View>
          ) : isQueryShort ? (
            <ScrollView style={{ maxHeight: 256 }} className="py-2" nestedScrollEnabled>
              <View className="flex-row items-center justify-between px-4 py-1.5">
                <Text className="text-xs font-semibold text-zinc-500">{strings.recentSearches}</Text>
                {recent.length > 0 && (
                  <Pressable onPress={handleClearRecent}>
                    <Text className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">{strings.clearAll}</Text>
                  </Pressable>
                )}
              </View>
              {recent.length > 0 ? (
                recent.map((item) =>
                  renderResultRow(`${item.type}-${item.id}`, item.name, item.subtext, item.avatar, () => handleSelectRecent(item))
                )
              ) : (
                <Text className="px-4 py-6 text-center text-sm text-zinc-500">{strings.noRecentSearches}</Text>
              )}
            </ScrollView>
          ) : (
            <ScrollView style={{ maxHeight: 256 }} className="py-2" nestedScrollEnabled>
              {results.length > 0 ? (
                results.map((item) => {
                  const recentItem = resultToRecent(item, filter);
                  return renderResultRow(`${filter}-${recentItem.id}`, recentItem.name, recentItem.subtext, recentItem.avatar, () =>
                    handleSelectResult(item)
                  );
                })
              ) : (
                <Text className="p-4 text-center text-sm text-zinc-500">{strings.noResultsFound}</Text>
              )}
            </ScrollView>
          )}
        </View>
      )}
    </View>
  );
}
