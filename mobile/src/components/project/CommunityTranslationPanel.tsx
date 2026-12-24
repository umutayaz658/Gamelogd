import { useMemo, useState } from 'react';
import { Pressable, Text, TextInput, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { ArrowLeft, ArrowRight, Filter, Languages, Search } from 'lucide-react-native';

import ConfirmDialog from '@/components/ui/ConfirmDialog';
import SelectPickerModal from '@/components/ui/SelectPickerModal';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { useCatalog } from '@/lib/hooks/useCatalog';
import { useProjectTranslations } from '@/lib/hooks/useProjectTranslations';
import { useMemberPermissions } from '@/lib/hooks/useMemberPermissions';
import { matchGlossaryLocks } from '@/lib/glossaryMatch';
import { strings } from '@/lib/strings';
import TranslationKeyCard from './TranslationKeyCard';
import ContributorsPanel from './ContributorsPanel';
import type { CldrCategory, CommunityTranslation, TranslationKeyCatalogEntry } from '@/types';

type SuggestionPayload = { text?: string; plural_forms?: Partial<Record<CldrCategory, string>> };
type StatusFilter = 'all' | 'needs_translation' | 'has_official';
type OpenFilter = 'language' | 'namespace' | 'status' | null;

interface CommunityTranslationPanelProps {
  projectId: number;
  organisationId: number | null;
  /** Called right before `view` flips — lets the screen that owns the outer FlatList re-pin
   * its scroll offset across the switch (see that screen's own comment on why this is needed:
   * Contributors' first paint is much shorter than the translations list, which can otherwise
   * clamp the scroll offset down to 0). Optional so this component still works standalone. */
  onViewWillChange?: () => void;
}

// Port of frontend/src/components/localisation/CommunityLocalisationPanel.tsx. Everything —
// language/namespace/status filters, search, per-key suggest/vote/approve/unapprove/delete, and
// the "Contributors" ranked-list sub-view (ContributorsPanel.tsx) — is here. Single shared
// SelectPickerModal (not one per filter) per the established "don't mount multiple Modal
// siblings" lesson from Faz 2. The strings<->contributors view switch fades each half (header
// row, content area) independently via Reanimated's entering/exiting, both keyed off `view` so
// React treats each branch as a distinct element — smoother than the old hard cut, per explicit
// user feedback that the switch felt like a page reload.
export default function CommunityTranslationPanel({ projectId, organisationId, onViewWillChange }: CommunityTranslationPanelProps) {
  const { user } = useAuth();
  const toast = useToast();
  const { height: windowHeight } = useWindowDimensions();
  const { catalog } = useCatalog(projectId);
  const { contributions, forKeyLang, submit, update, vote, approve, unapprove, remove } = useProjectTranslations(projectId);
  const { hasPermission } = useMemberPermissions(organisationId, projectId);

  const [view, setView] = useState<'strings' | 'contributors'>('strings');
  const switchView = (next: 'strings' | 'contributors') => {
    onViewWillChange?.();
    setView(next);
  };
  const [language, setLanguage] = useState('');
  const activeLanguage = language || catalog?.languages[0]?.code || '';
  const activeLocale = catalog?.languages.find((l) => l.code === activeLanguage);
  const pluralCategories = activeLocale?.plural_categories ?? [];

  const [namespaceFilter, setNamespaceFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [search, setSearch] = useState('');
  const [openFilter, setOpenFilter] = useState<OpenFilter>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CommunityTranslation | null>(null);

  const canApprove = hasPermission('community_translation.approve');
  const canDeleteAny = hasPermission('community_translation.delete');

  const namespaces = useMemo(() => {
    if (!catalog) return ['all'];
    return ['all', ...Array.from(new Set(catalog.keys.map((k) => k.namespace).filter(Boolean)))];
  }, [catalog]);

  const approvedKeySet = useMemo(
    () => new Set(contributions.filter((c) => c.language === activeLanguage && c.status === 'approved').map((c) => c.key)),
    [contributions, activeLanguage]
  );

  const filteredKeys = useMemo(() => {
    if (!catalog) return [];
    return catalog.keys.filter((k) => {
      if (namespaceFilter !== 'all' && k.namespace !== namespaceFilter) return false;
      if (statusFilter === 'needs_translation' && approvedKeySet.has(k.key)) return false;
      if (statusFilter === 'has_official' && !approvedKeySet.has(k.key)) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        if (!k.key.toLowerCase().includes(q) && !k.base_text.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [catalog, namespaceFilter, statusFilter, search, approvedKeySet]);

  const handleSubmit = (key: string, payload: SuggestionPayload) =>
    submit(key, activeLanguage, payload).catch((err) =>
      toast.error(err.response?.data?.non_field_errors?.[0] || err.response?.data?.detail || strings.failedToSubmitTranslation)
    );

  const handleUpdateOwn = (c: CommunityTranslation, payload: SuggestionPayload) =>
    update(c, payload).catch((err) =>
      toast.error(err.response?.data?.non_field_errors?.[0] || err.response?.data?.detail || strings.failedToUpdateTranslation)
    );

  const handleApprove = (c: CommunityTranslation) => {
    setBusyId(c.id);
    approve(c)
      .catch(() => toast.error(strings.failedToApproveTranslation))
      .finally(() => setBusyId(null));
  };

  const handleUnapprove = (c: CommunityTranslation) => {
    setBusyId(c.id);
    unapprove(c)
      .catch(() => toast.error(strings.failedToUnapproveTranslation))
      .finally(() => setBusyId(null));
  };

  const performDelete = () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    remove(target)
      .catch(() => toast.error(strings.failedToDeleteTranslation))
      .finally(() => setDeleteTarget(null));
  };

  const languageOptions = (catalog?.languages ?? []).map((l) => ({ value: l.code, label: l.name }));
  const namespaceOptions = namespaces.map((ns) => ({ value: ns, label: ns === 'all' ? strings.allNamespaces : ns }));
  const statusOptions = [
    { value: 'all', label: strings.filterAll },
    { value: 'needs_translation', label: strings.needsTranslation },
    { value: 'has_official', label: strings.translatedFilter },
  ];

  return (
    <View className="gap-4">
      {view === 'contributors' ? (
        <Animated.View key="contributors-header" entering={FadeIn.duration(180)} exiting={FadeOut.duration(150)}>
          <Pressable onPress={() => switchView('strings')} className="flex-row items-center gap-1.5 self-start">
            <ArrowLeft size={16} color="#ffffff" />
            <Text className="text-lg font-bold text-white">{strings.contributors}</Text>
          </Pressable>
        </Animated.View>
      ) : (
        <Animated.View key="strings-header" entering={FadeIn.duration(180)} exiting={FadeOut.duration(150)} className="gap-2">
          <View className="flex-row items-center gap-2">
            <View className="relative min-w-[160px] flex-1 justify-center">
              <View className="absolute left-3 z-10">
                <Search size={14} color="#52525b" />
              </View>
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder={strings.searchStringsPlaceholder}
                placeholderTextColor="#52525b"
                className="rounded-xl border border-zinc-800 bg-zinc-900 py-2 pl-8 pr-3 text-xs text-white"
              />
            </View>
            <Pressable onPress={() => switchView('contributors')} className="flex-row items-center gap-1 px-1">
              <Text className="text-xs font-bold text-blue-400">{strings.contributors}</Text>
              <ArrowRight size={13} color="#60a5fa" />
            </Pressable>
          </View>
          <View className="flex-row flex-wrap items-center gap-2">
            <Pressable onPress={() => setOpenFilter('language')} className="flex-row items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2">
              <Languages size={14} color="#d4d4d8" />
              <Text className="text-xs font-bold text-zinc-300">{languageOptions.find((o) => o.value === activeLanguage)?.label ?? strings.languageLabel}</Text>
            </Pressable>
            <Pressable onPress={() => setOpenFilter('namespace')} className="flex-row items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2">
              <Filter size={14} color="#d4d4d8" />
              <Text className="text-xs font-bold text-zinc-300">{namespaceOptions.find((o) => o.value === namespaceFilter)?.label}</Text>
            </Pressable>
            <Pressable onPress={() => setOpenFilter('status')} className="flex-row items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2">
              <Filter size={14} color="#d4d4d8" />
              <Text className="text-xs font-bold text-zinc-300">{statusOptions.find((o) => o.value === statusFilter)?.label}</Text>
            </Pressable>
          </View>
        </Animated.View>
      )}

      {view === 'contributors' ? (
        // Root-cause fix for the outer FlatList's scroll resetting to 0: Contributors' first
        // paint (before its own fetch resolves) can be shorter than one screen, and once the
        // list content is shorter than the viewport, RN clamps the scroll offset down to fit —
        // 0, since this is the list's only item. A minHeight matching the window keeps content
        // at least one screen tall at every moment of the switch, so that clamp never triggers,
        // instead of trying to out-guess its timing with scrollToOffset calls (see
        // onViewWillChange in the screen that owns this FlatList for the backup version of that).
        <Animated.View
          key="contributors-body"
          entering={FadeIn.duration(180)}
          exiting={FadeOut.duration(150)}
          style={{ minHeight: windowHeight }}
        >
          <ContributorsPanel projectId={projectId} catalog={catalog} />
        </Animated.View>
      ) : (
        <Animated.View key="strings-body" entering={FadeIn.duration(180)} exiting={FadeOut.duration(150)} className="gap-2.5">
          {catalog && !catalog.has_key_catalog ? (
            <Text className="py-16 text-center text-sm text-zinc-600">{strings.teamHasntPublishedStrings}</Text>
          ) : catalog && filteredKeys.length === 0 ? (
            <Text className="py-16 text-center text-sm text-zinc-600">{strings.noStringsMatchFilter}</Text>
          ) : (
            filteredKeys.map((entry: TranslationKeyCatalogEntry) => (
              <TranslationKeyCard
                key={entry.key}
                entry={entry}
                language={activeLanguage}
                pluralCategories={pluralCategories}
                glossaryLocks={matchGlossaryLocks(entry.base_text, catalog?.glossary ?? [], activeLanguage)}
                contributions={forKeyLang(entry.key, activeLanguage)}
                currentUserId={user?.id ?? null}
                canApprove={canApprove}
                canDeleteAny={canDeleteAny}
                busy={busyId !== null}
                onSubmit={handleSubmit}
                onUpdateOwn={handleUpdateOwn}
                onVote={vote}
                onApprove={handleApprove}
                onUnapprove={handleUnapprove}
                onDelete={(c) => setDeleteTarget(c)}
              />
            ))
          )}
        </Animated.View>
      )}

      <SelectPickerModal
        visible={openFilter === 'language'}
        onClose={() => setOpenFilter(null)}
        title={strings.languageLabel}
        options={languageOptions}
        value={activeLanguage}
        onSelect={setLanguage}
      />
      <SelectPickerModal
        visible={openFilter === 'namespace'}
        onClose={() => setOpenFilter(null)}
        title={strings.namespaceLabel}
        options={namespaceOptions}
        value={namespaceFilter}
        onSelect={setNamespaceFilter}
      />
      <SelectPickerModal
        visible={openFilter === 'status'}
        onClose={() => setOpenFilter(null)}
        title={strings.status}
        options={statusOptions}
        value={statusFilter}
        onSelect={(v) => setStatusFilter(v as StatusFilter)}
      />

      <ConfirmDialog
        visible={deleteTarget !== null}
        title={strings.deleteTranslationTitle}
        message={strings.deleteTranslationDesc}
        isDanger
        onConfirm={performDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </View>
  );
}
