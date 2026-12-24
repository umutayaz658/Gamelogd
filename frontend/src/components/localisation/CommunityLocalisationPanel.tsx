'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Languages, Search, ArrowRight, ArrowLeft } from 'lucide-react';
import api from '@/lib/api';
import { cn } from '@/lib/utils';
import { useTranslation } from '@/lib/useTranslation';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import ConfirmDeleteModal from '@/components/devs/ConfirmDeleteModal';
import TranslationKeyCard from './TranslationKeyCard';
import FilterDropdown from './FilterDropdown';
import ContributorsPanel from './ContributorsPanel';
import { useProjectTranslations } from './useProjectTranslations';
import { useCatalog } from './useCatalog';
import { matchGlossaryLocks } from './glossaryMatch';
import type { CldrCategory, CommunityTranslation, TranslationKeyCatalogEntry } from '@/types';

type SuggestionPayload = { text?: string; plural_forms?: Partial<Record<CldrCategory, string>> };

const SLASH_SEPARATOR = '/';

interface CommunityLocalisationPanelProps {
    projectId: number | null;
    organisationId: number | null;
    /** Devs-only slot (e.g. a board switcher) — omitted on the public project page. Kept for
     * parity with FeedbackPanel's headerExtra in case this is ever mounted inside Devs too. */
    headerExtra?: React.ReactNode;
    stickyTopClassName?: string;
    emptyProjectMessage?: string;
}

type StatusFilter = 'all' | 'needs_translation' | 'has_official';
type PanelView = 'strings' | 'contributors';

export default function CommunityLocalisationPanel({
    projectId, organisationId, headerExtra,
    stickyTopClassName = 'top-0',
    emptyProjectMessage = 'Select a project to view its translations.',
}: CommunityLocalisationPanelProps) {
    const { user } = useAuth();
    const toast = useToast();
    const { t } = useTranslation();

    const { catalog, loading: catalogLoading } = useCatalog(projectId);
    const { contributions, forKeyLang, submit, update, vote, approve, unapprove, remove } = useProjectTranslations(projectId);

    const [language, setLanguage] = useState('');
    const activeLanguage = language || catalog?.languages[0]?.code || '';
    const activeLocale = catalog?.languages.find((l) => l.code === activeLanguage);
    const pluralCategories = activeLocale?.plural_categories ?? [];

    const [namespaceFilter, setNamespaceFilter] = useState('all');
    const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
    const [search, setSearch] = useState('');
    const [view, setView] = useState<PanelView>('strings');
    const [permissions, setPermissions] = useState<string[]>([]);

    // Switching `view` swaps the sticky header + content area via AnimatePresence, which
    // unmounts the clicked <button> itself as part of removing the exiting branch — when a
    // focused element is removed from the DOM, the browser moves focus to <body>, and that
    // focus change is what was actually scrolling the page to (0,0), not a layout reflow from
    // the content height changing. Blurring the button before the switch starts prevents that
    // outright. Only ONE follow-up correction (next frame) runs after that — an earlier version
    // also re-asserted scrollY on a handful of later timeouts as a safety net, but firing
    // window.scrollTo repeatedly while framer-motion's own height/opacity transition is still
    // playing fought with it and was visible as a brief flash on narrow (mobile-width) layouts,
    // where the header's height delta between the two views is largest. The real "settle" point
    // is handled by onAnimationComplete on the motion.div elements below instead, which fires
    // exactly when the transition finishes rather than at a guessed delay.
    const scrollYRef = useRef(0);
    const switchView = (next: PanelView, e?: React.MouseEvent<HTMLButtonElement>) => {
        e?.currentTarget.blur();
        scrollYRef.current = window.scrollY;
        setView(next);
    };
    const restoreScroll = () => window.scrollTo(window.scrollX, scrollYRef.current);
    useLayoutEffect(() => {
        restoreScroll();
        const raf = requestAnimationFrame(restoreScroll);
        return () => cancelAnimationFrame(raf);
    }, [view]);
    const [busyId, setBusyId] = useState<number | null>(null);
    const [deleteTarget, setDeleteTarget] = useState<CommunityTranslation | null>(null);

    const canApprove = permissions.includes('community_translation.approve');
    const canDeleteAny = permissions.includes('community_translation.delete');

    // Clearing permissions when there's no user/project is a pure state update, done
    // synchronously during render rather than as the effect's first branch below.
    // See https://react.dev/learn/you-might-not-need-an-effect
    const permsFetchKey = `${!!user}:${projectId}`;
    const [prevPermsFetchKey, setPrevPermsFetchKey] = useState(permsFetchKey);
    if (permsFetchKey !== prevPermsFetchKey) {
        setPrevPermsFetchKey(permsFetchKey);
        if (!user || !projectId) setPermissions([]);
    }

    useEffect(() => {
        if (!user || !projectId) return;
        const params = new URLSearchParams({ project: String(projectId) });
        if (organisationId) params.append('organisation', String(organisationId));
        api.get(`/my-permissions/?${params.toString()}`)
            .then((res) => setPermissions(res.data?.permissions ?? []))
            .catch(() => setPermissions([]));
    }, [user, projectId, organisationId]);

    const namespaces = useMemo(() => {
        if (!catalog) return ['all'];
        return ['all', ...Array.from(new Set(catalog.keys.map((k) => k.namespace).filter(Boolean)))];
    }, [catalog]);

    const approvedKeySet = useMemo(
        () => new Set(contributions.filter((c) => c.language === activeLanguage && c.status === 'approved').map((c) => c.key)),
        [contributions, activeLanguage],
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

    const handleSubmit = (key: string, payload: SuggestionPayload) => (
        submit(key, activeLanguage, payload).catch((err) => {
            toast.error(err.response?.data?.non_field_errors?.[0] || err.response?.data?.detail || err.response?.data?.text?.[0] || err.response?.data?.plural_forms?.[0] || 'Failed to submit translation.');
        })
    );

    const handleUpdateOwn = (c: CommunityTranslation, payload: SuggestionPayload) => (
        update(c, payload).catch((err) => toast.error(err.response?.data?.text?.[0] || err.response?.data?.plural_forms?.[0] || err.response?.data?.detail || 'Failed to update translation.'))
    );

    const handleApprove = (c: CommunityTranslation) => {
        setBusyId(c.id);
        approve(c).catch((err) => toast.error(err.response?.data?.detail || 'Failed to approve translation.')).finally(() => setBusyId(null));
    };

    const handleUnapprove = (c: CommunityTranslation) => {
        setBusyId(c.id);
        unapprove(c).catch((err) => toast.error(err.response?.data?.detail || 'Failed to unapprove translation.')).finally(() => setBusyId(null));
    };

    const performDelete = () => {
        if (!deleteTarget) return;
        const target = deleteTarget;
        remove(target)
            .catch((err) => toast.error(err.response?.data?.detail || 'Failed to delete translation.'))
            .finally(() => setDeleteTarget(null));
    };

    if (!projectId) {
        return (
            <div className="space-y-5">
                <div className="flex items-center gap-3">
                    {headerExtra}
                    {headerExtra && <span className="text-zinc-700 text-lg font-light" aria-hidden="true">{SLASH_SEPARATOR}</span>}
                    <h2 className="text-xl font-bold text-white">{t('localisation')}</h2>
                </div>
                <div className="text-center py-16 text-zinc-600">
                    <Languages className="w-10 h-10 mx-auto mb-3 opacity-30" />
                    <p className="text-sm">{emptyProjectMessage}</p>
                </div>
            </div>
        );
    }

    const searchBox = (
        <div className="relative flex-1 min-w-[180px] max-w-xs">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-600" />
            <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search"
                className="w-full bg-zinc-900 border border-zinc-800 rounded-xl pl-8 pr-3 py-2 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-blue-500 transition-all"
            />
        </div>
    );
    // Mobile-row variant of searchBox — no max-w-xs cap, so it fills whatever width is left
    // next to contributorsLink in the narrow two-row layout below (desktop keeps searchBox
    // as-is, unchanged).
    const searchBoxMobile = (
        <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-600" />
            <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search"
                className="w-full bg-zinc-900 border border-zinc-800 rounded-xl pl-8 pr-3 py-2 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-blue-500 transition-all"
            />
        </div>
    );
    const languageFilter = (
        <FilterDropdown
            label="Language"
            icon={Languages}
            value={activeLanguage}
            options={(catalog?.languages ?? []).map((l) => ({ key: l.code, label: l.name }))}
            onChange={setLanguage}
        />
    );
    const namespaceFilterEl = (
        <FilterDropdown
            label="Namespace"
            value={namespaceFilter}
            options={namespaces.map((ns) => ({ key: ns, label: ns === 'all' ? 'All namespaces' : ns }))}
            onChange={setNamespaceFilter}
        />
    );
    const statusFilterEl = (
        <FilterDropdown
            label="Status"
            value={statusFilter}
            options={[
                { key: 'all' as StatusFilter, label: 'All' },
                { key: 'needs_translation' as StatusFilter, label: 'Needs translation' },
                { key: 'has_official' as StatusFilter, label: 'Translated' },
            ]}
            onChange={setStatusFilter}
        />
    );
    // Deliberately NOT a bordered filter-chip like the other buttons: it navigates to a
    // different view rather than filtering the current one, so it reads as a link (colored
    // text + arrow, no box) instead of looking like one more filter button — same treatment
    // on desktop and mobile/web-mobile-view now (desktop used to keep the old boxed style,
    // which was an inconsistency, not a deliberate choice).
    const contributorsLink = (
        <button
            onClick={(e) => switchView('contributors', e)}
            className="ml-auto flex items-center gap-1 px-1 text-xs font-bold text-blue-400 hover:text-blue-300 transition-colors whitespace-nowrap"
        >
            {t('contributors')} <ArrowRight className="w-3.5 h-3.5" />
        </button>
    );

    return (
        <div className="space-y-4">
            <div className={cn('sticky z-20 bg-zinc-950 -mx-1 px-1', stickyTopClassName)}>
              <AnimatePresence mode="wait" initial={false}>
                <motion.div key={view} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }} onAnimationComplete={restoreScroll}>
                {view === 'contributors' ? (
                    <div className="flex items-center gap-3">
                        {headerExtra}
                        {headerExtra && <span className="text-zinc-700 text-lg font-light" aria-hidden="true">{SLASH_SEPARATOR}</span>}
                        <button onClick={(e) => switchView('strings', e)} className="flex items-center gap-1.5 text-xl font-bold text-white hover:text-zinc-300 transition-colors">
                            <ArrowLeft className="w-4 h-4" /> {t('contributors')}
                        </button>
                    </div>
                ) : headerExtra ? (
                    <div className="flex items-center justify-between gap-4 flex-wrap">
                        <div className="flex items-center gap-3">
                            {headerExtra}
                            <span className="text-zinc-700 text-lg font-light" aria-hidden="true">{SLASH_SEPARATOR}</span>
                            <h2 className="text-xl font-bold text-white">{t('localisation')}</h2>
                        </div>
                        <div className="flex items-center gap-2 flex-wrap">
                            {searchBox}
                            {languageFilter}
                            {namespaceFilterEl}
                            {statusFilterEl}
                            {contributorsLink}
                        </div>
                    </div>
                ) : (
                    <>
                        {/* Desktop — single row, unchanged */}
                        <div className="hidden md:flex items-center gap-2 flex-wrap">
                            {searchBox}
                            {languageFilter}
                            {namespaceFilterEl}
                            {statusFilterEl}
                            {contributorsLink}
                        </div>
                        {/* Mobile / web-mobile-view — two rows: search (fills remaining width)
                            + Contributors link on top, the 3 filters below. */}
                        <div className="flex md:hidden flex-col gap-2">
                            <div className="flex items-center gap-2">
                                {searchBoxMobile}
                                {contributorsLink}
                            </div>
                            <div className="flex items-center gap-2 flex-wrap">
                                {languageFilter}
                                {namespaceFilterEl}
                                {statusFilterEl}
                            </div>
                        </div>
                    </>
                )}
                </motion.div>
              </AnimatePresence>
            </div>

            <AnimatePresence mode="wait" initial={false}>
              {/* min-h-screen: Contributors' own first paint (before its fetch resolves) has no
                  rows and no "no results" message yet (loading suppresses both), so it's briefly
                  much shorter than the strings list it replaces. If that's shorter than the
                  viewport, the browser clamps scrollY down to fit — a minimum height here (same
                  fix as the native app's windowHeight one) keeps content tall enough that the
                  clamp never triggers, rather than reacting to it after the fact with scrollTo. */}
              <motion.div key={view} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }} onAnimationComplete={restoreScroll} className="min-h-screen">
              {view === 'contributors' ? (
                <ContributorsPanel projectId={projectId} />
            ) : (
                <>
                    <div className="space-y-2.5">
                        {!catalogLoading && catalog && !catalog.has_key_catalog ? (
                            <div className="text-center py-16 text-zinc-600">
                                <Languages className="w-10 h-10 mx-auto mb-3 opacity-30" />
                                <p className="text-sm">{t('teamHasntPublishedStrings')}</p>
                            </div>
                        ) : !catalogLoading && filteredKeys.length === 0 ? (
                            <div className="text-center py-16 text-zinc-600">
                                <Languages className="w-10 h-10 mx-auto mb-3 opacity-30" />
                                <p className="text-sm">{t('noStringsMatchFilter')}</p>
                            </div>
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
                    </div>

                    <ConfirmDeleteModal
                        isOpen={!!deleteTarget}
                        title="Delete this suggestion?"
                        description="This will permanently remove the translation suggestion. This cannot be undone."
                        onConfirm={performDelete}
                        onCancel={() => setDeleteTarget(null)}
                    />
                </>
            )}
              </motion.div>
            </AnimatePresence>
        </div>
    );
}
