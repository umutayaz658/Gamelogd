import { useCallback, useEffect, useRef, useState } from 'react';

import api from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import type { CldrCategory, CommunityTranslation } from '@/types';

type SuggestionPayload = { text?: string; plural_forms?: Partial<Record<CldrCategory, string>> };

// Port of frontend/src/components/localisation/useProjectTranslations.ts — fetches and mutates
// every CommunityTranslation row for a project (all languages), the single data source both
// submission/voting and moderation (approve/reject/delete) read and write through.
export function useProjectTranslations(projectId: number | null) {
  const { user } = useAuth();
  const [contributions, setContributions] = useState<CommunityTranslation[]>([]);
  const [loading, setLoading] = useState(false);
  const refetchSeqRef = useRef(0);

  const refetch = useCallback(() => {
    if (!projectId) {
      setContributions([]);
      return;
    }
    const seq = ++refetchSeqRef.current;
    setLoading(true);
    const fetchAllPages = async () => {
      const all: CommunityTranslation[] = [];
      let page = 1;
      for (;;) {
        const res = await api.get(`/community-translations/?project=${projectId}&page=${page}`);
        const results: CommunityTranslation[] = res.data.results ?? res.data;
        all.push(...results);
        if (!res.data.next || page >= 25) break;
        page += 1;
      }
      return all;
    };
    fetchAllPages()
      .then((all) => {
        if (seq === refetchSeqRef.current) setContributions(all);
      })
      .catch(() => {
        if (seq === refetchSeqRef.current) setContributions([]);
      })
      .finally(() => {
        if (seq === refetchSeqRef.current) setLoading(false);
      });
  }, [projectId]);

  // Deferred via a macrotask (same technique as useGameSearch.ts/useGlobalSearch.ts's debounce)
  // rather than calling refetch() directly in the effect body — refetch synchronously flips
  // `loading`/`contributions`, which a bare `useEffect(() => refetch(), [refetch])` would do
  // within the effect's own synchronous execution.
  useEffect(() => {
    const timeout = setTimeout(() => refetch(), 0);
    return () => clearTimeout(timeout);
  }, [refetch]);

  const forKeyLang = useCallback(
    (key: string, language: string) => contributions.filter((c) => c.key === key && c.language === language),
    [contributions]
  );

  const submit = useCallback(
    (key: string, language: string, payload: SuggestionPayload) =>
      api.post('/community-translations/', { project: projectId, key, language, ...payload }).then(() => {
        refetch();
      }),
    [projectId, refetch]
  );

  const update = useCallback(
    (contribution: CommunityTranslation, payload: SuggestionPayload) =>
      api.patch(`/community-translations/${contribution.id}/`, payload).then(() => {
        refetch();
      }),
    [refetch]
  );

  const vote = useCallback(
    (c: CommunityTranslation) => {
      if (!user) return;
      const wasVoted = c.is_voted;
      setContributions((prev) =>
        prev.map((item) =>
          item.id === c.id ? { ...item, is_voted: !wasVoted, votes_count: Math.max(0, item.votes_count + (wasVoted ? -1 : 1)) } : item
        )
      );
      api.post('/likes/', { community_translation: c.id }).catch(() => {
        setContributions((prev) =>
          prev.map((item) =>
            item.id === c.id ? { ...item, is_voted: wasVoted, votes_count: Math.max(0, item.votes_count + (wasVoted ? 1 : -1)) } : item
          )
        );
      });
    },
    [user]
  );

  const approve = useCallback(
    (c: CommunityTranslation) =>
      api.post(`/community-translations/${c.id}/approve/`).then(() => {
        refetch();
      }),
    [refetch]
  );

  const unapprove = useCallback(
    (c: CommunityTranslation) =>
      api.post(`/community-translations/${c.id}/unapprove/`).then(() => {
        refetch();
      }),
    [refetch]
  );

  const remove = useCallback(
    (c: CommunityTranslation) =>
      api.delete(`/community-translations/${c.id}/`).then(() => {
        setContributions((prev) => prev.filter((item) => item.id !== c.id));
      }),
    []
  );

  return { contributions, loading, refetch, forKeyLang, submit, update, vote, approve, unapprove, remove };
}
