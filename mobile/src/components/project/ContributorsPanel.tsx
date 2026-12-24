import { useEffect, useState } from 'react';
import { Modal, Pressable, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import Svg, { Circle } from 'react-native-svg';
import { ChevronLeft, ChevronRight, Info, Search, X } from 'lucide-react-native';

import api from '@/lib/api';
import Avatar from '@/components/ui/Avatar';
import SelectPickerModal from '@/components/ui/SelectPickerModal';
import { getImageUrl, formatHandle } from '@/lib/utils';
import { strings } from '@/lib/strings';
import type { ContributorSummary, ContributorListResponse, TranslationKeyCatalog } from '@/types';

const PAGE_SIZE = 50;

// Same fixed hue order as web's ContributorsPanel.tsx (dataviz skill's validated default) —
// slot assignment is by rank within a single contributor's own language breakdown.
const CHART_COLORS = ['#3987e5', '#d95926', '#199e70', '#c98500', '#d55181', '#008300', '#9085e9', '#e66767'];
const OTHER_COLOR = '#898781';
const DONUT_RADIUS = 40;
const DONUT_CIRCUMFERENCE = 2 * Math.PI * DONUT_RADIUS;

function badgeFor(role: ContributorSummary['role_badge']) {
  // Both icons dropped per explicit user feedback — matches web's own badgeFor. "Org" spelled
  // out as "Organisation" too, same request.
  if (role === 'team') return { label: strings.teamBadge, color: '#34d399', className: 'border-emerald-500/20 bg-emerald-500/10' };
  if (role === 'org') return { label: strings.orgBadge, color: '#60a5fa', className: 'border-blue-500/20 bg-blue-500/10' };
  return null;
}

function computeDonutSegments(byLanguage: Record<string, number>) {
  const entries = Object.entries(byLanguage).sort((a, b) => b[1] - a[1]);
  const total = entries.reduce((sum, [, chars]) => sum + chars, 0) || 1;
  let cumulative = 0;
  return entries.map(([code, chars], i) => {
    const pct = chars / total;
    const dasharray = `${pct * DONUT_CIRCUMFERENCE} ${DONUT_CIRCUMFERENCE - pct * DONUT_CIRCUMFERENCE}`;
    const dashoffset = -cumulative * DONUT_CIRCUMFERENCE;
    cumulative += pct;
    return { code, chars, pct, dasharray, dashoffset, color: i < CHART_COLORS.length ? CHART_COLORS[i] : OTHER_COLOR };
  });
}

interface ContributorsPanelProps {
  projectId: number;
  // Passed down from CommunityTranslationPanel (which already calls useCatalog itself)
  // rather than calling useCatalog(projectId) again here — that hook has no shared
  // cache of its own (plain useState/useEffect, unlike useMemberPermissions' SWR), so
  // fetching it a second time for the same project was a fully redundant network call
  // every time this sub-view opened.
  catalog: TranslationKeyCatalog | null;
}

// Mobile port of frontend/src/components/localisation/ContributorsPanel.tsx — the ranked
// list + search/language filter + pagination + per-contributor donut-chart breakdown modal,
// matching web's data and design (via react-native-svg, already a transitive dependency
// through lucide-react-native's icon rendering).
export default function ContributorsPanel({ projectId, catalog }: ContributorsPanelProps) {
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [language, setLanguage] = useState('');
  const [languageFilterOpen, setLanguageFilterOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<ContributorListResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [detail, setDetail] = useState<ContributorSummary | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  // Reset to page 1 whenever the filters change, and flip "loading" on right before a fetch
  // starts — pure state updates during render, matching web's own useState-diff pattern
  // (see ContributorsPanel.tsx and CommunityLocalisationPanel.tsx's own comments on this).
  const filterKey = `${language}:${debouncedSearch}`;
  const [prevFilterKey, setPrevFilterKey] = useState(filterKey);
  if (filterKey !== prevFilterKey) {
    setPrevFilterKey(filterKey);
    setPage(1);
  }

  const fetchKey = `${projectId}:${page}:${language}:${debouncedSearch}`;
  const [prevFetchKey, setPrevFetchKey] = useState(fetchKey);
  if (fetchKey !== prevFetchKey) {
    setPrevFetchKey(fetchKey);
    setLoading(true);
  }

  useEffect(() => {
    api
      .get(`/projects/${projectId}/localisation/contributors/`, {
        params: { page, page_size: PAGE_SIZE, language: language || undefined, q: debouncedSearch || undefined },
      })
      .then((res) => setData(res.data))
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, [projectId, page, language, debouncedSearch]);

  const localeName = (code: string) => catalog?.languages.find((l) => l.code === code)?.name ?? code;
  const languageOptions = [
    { value: '', label: strings.allLanguages },
    ...(catalog?.languages ?? []).map((l) => ({ value: l.code, label: l.name })),
  ];
  const totalPages = data ? Math.max(1, Math.ceil(data.count / PAGE_SIZE)) : 1;
  const detailSegments = detail ? computeDonutSegments(detail.by_language) : [];

  return (
    <View className="gap-4">
      <View className="flex-row items-center gap-2">
        <View className="relative min-w-[160px] flex-1 justify-center">
          <View className="absolute left-3 z-10">
            <Search size={14} color="#52525b" />
          </View>
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder={strings.searchContributorsPlaceholder}
            placeholderTextColor="#52525b"
            className="rounded-xl border border-zinc-800 bg-zinc-900 py-2 pl-8 pr-3 text-xs text-white"
          />
        </View>
        <Pressable onPress={() => setLanguageFilterOpen(true)} className="rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2">
          <Text className="text-xs font-bold text-zinc-300">{languageOptions.find((o) => o.value === language)?.label}</Text>
        </Pressable>
      </View>

      <View className="gap-2">
        {!loading && data?.results.length === 0 && (
          <Text className="py-16 text-center text-sm text-zinc-600">{strings.noContributorsMatchFilter}</Text>
        )}
        {data?.results.map((c) => {
          const badge = badgeFor(c.role_badge);
          const displayValue = language ? (c.by_language[language] ?? 0) : c.total_characters;
          return (
            <Pressable
              key={c.user.id}
              onPress={() => setDetail(c)}
              className="flex-row items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-900/50 p-3"
            >
              <Pressable onPress={() => router.push(`/${c.user.username}` as never)}>
                <Avatar uri={getImageUrl(c.user.avatar, c.user.username)} className="h-9 w-9 rounded-full bg-zinc-800" />
              </Pressable>
              <View className="flex-1 gap-0.5">
                <View className="flex-row items-center gap-2">
                  <Pressable onPress={() => router.push(`/${c.user.username}` as never)}>
                    <Text className="text-sm font-bold text-white" numberOfLines={1}>
                      {c.user.real_name || c.user.username}
                    </Text>
                  </Pressable>
                  {badge && (
                    <View className={`flex-row items-center gap-1 rounded-full border px-1.5 py-0.5 ${badge.className}`}>
                      <Text className="text-[9px] font-bold uppercase tracking-wider" style={{ color: badge.color }}>
                        {badge.label}
                      </Text>
                    </View>
                  )}
                </View>
                <Text className="text-xs text-zinc-500" numberOfLines={1}>
                  {formatHandle(c.user.username)}
                </Text>
              </View>
              <View className="flex-row items-center gap-1.5">
                <Text className="font-mono text-sm font-bold text-zinc-300">{displayValue}</Text>
                <Info size={14} color="#52525b" />
              </View>
            </Pressable>
          );
        })}
      </View>

      {data && totalPages > 1 && (
        <View className="flex-row items-center justify-center gap-2 pt-2">
          <Pressable
            onPress={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1}
            className="rounded-lg border border-zinc-800 p-2"
            style={{ opacity: page <= 1 ? 0.3 : 1 }}
          >
            <ChevronLeft size={16} color="#a1a1aa" />
          </Pressable>
          <Text className="px-2 text-xs text-zinc-500">{[strings.page, page, '/', totalPages].join(' ')}</Text>
          <Pressable
            onPress={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page >= totalPages}
            className="rounded-lg border border-zinc-800 p-2"
            style={{ opacity: page >= totalPages ? 0.3 : 1 }}
          >
            <ChevronRight size={16} color="#a1a1aa" />
          </Pressable>
        </View>
      )}

      <SelectPickerModal
        visible={languageFilterOpen}
        onClose={() => setLanguageFilterOpen(false)}
        title={strings.languageLabel}
        options={languageOptions}
        value={language}
        onSelect={setLanguage}
      />

      <Modal visible={!!detail} transparent animationType="fade" onRequestClose={() => setDetail(null)}>
        <Pressable className="flex-1 items-center justify-center bg-black/60 p-4" onPress={() => setDetail(null)}>
          <Pressable onPress={(e) => e.stopPropagation()} className="w-full max-w-md gap-4 rounded-2xl border border-zinc-800 bg-zinc-950 p-5">
            {detail && (
              <>
                <View className="flex-row items-center justify-between">
                  <View className="flex-row items-center gap-3">
                    <Avatar uri={getImageUrl(detail.user.avatar, detail.user.username)} className="h-10 w-10 rounded-full bg-zinc-800" />
                    <View>
                      <Text className="text-sm font-bold text-white">{detail.user.real_name || detail.user.username}</Text>
                      <Text className="text-xs text-zinc-500">{formatHandle(detail.user.username)}</Text>
                    </View>
                  </View>
                  <Pressable onPress={() => setDetail(null)} hitSlop={8}>
                    <X size={18} color="#71717a" />
                  </Pressable>
                </View>
                <View className="flex-row items-center gap-5">
                  <View style={{ width: 128, height: 128 }} className="flex-shrink-0 items-center justify-center">
                    <Svg width={128} height={128} viewBox="0 0 100 100" style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
                      {detailSegments.length === 0 ? (
                        <Circle cx={50} cy={50} r={DONUT_RADIUS} fill="none" stroke="#2c2c2a" strokeWidth={16} />
                      ) : (
                        detailSegments.map((s) => (
                          <Circle
                            key={s.code}
                            cx={50}
                            cy={50}
                            r={DONUT_RADIUS}
                            fill="none"
                            stroke={s.color}
                            strokeWidth={16}
                            strokeDasharray={s.dasharray}
                            strokeDashoffset={s.dashoffset}
                            strokeLinecap="butt"
                          />
                        ))
                      )}
                    </Svg>
                    <Text className="text-lg font-bold text-white">{detail.total_characters}</Text>
                    <Text className="text-[9px] uppercase tracking-wider text-zinc-500">{strings.charsUnit}</Text>
                  </View>
                  <View className="min-w-0 flex-1 gap-1.5">
                    {detailSegments.map((s) => (
                      <View key={s.code} className="flex-row items-center gap-2">
                        <View className="h-2.5 w-2.5 flex-shrink-0 rounded-sm" style={{ backgroundColor: s.color }} />
                        <Text className="flex-1 text-xs text-zinc-300" numberOfLines={1}>
                          {localeName(s.code)}
                        </Text>
                        <Text className="flex-shrink-0 font-mono text-xs text-zinc-500">{s.chars}</Text>
                      </View>
                    ))}
                    {detailSegments.length === 0 && <Text className="text-xs text-zinc-600">{strings.noApprovedContributionsYet}</Text>}
                  </View>
                </View>
              </>
            )}
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}
