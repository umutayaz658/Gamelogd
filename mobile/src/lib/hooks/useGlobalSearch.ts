import { useEffect, useRef, useState } from 'react';

import api, { unwrapList } from '@/lib/api';
import { GlobalSearchResult } from '@/types';

interface UseGlobalSearchOptions {
  debounceMs?: number;
  minLength?: number;
}

interface UseGlobalSearchResult {
  query: string;
  setQuery: (q: string) => void;
  results: GlobalSearchResult[];
  isLoading: boolean;
}

// Mirrors frontend/src/components/Navbar.tsx's `searchGames` — the TopHeader search icon's
// own feature (games + IGDB companies combined via GET /games/global-search/, 300ms
// debounce, 2-char minimum, capped to 6 results client-side same as web's `.slice(0, 6)`).
// Distinct from useGameSearch.ts (games only, GET /games/?search=, used by LogGameModal/
// TopFavoritesGrid/GameSearchModal) and from web's separate desktop-only SidebarSearch
// (users/organisations/projects) — that one has no mobile equivalent, it only renders
// inside web's `hidden lg:block` left sidebar, which doesn't exist on mobile at all.
export function useGlobalSearch(options: UseGlobalSearchOptions = {}): UseGlobalSearchResult {
  const { debounceMs = 300, minLength = 2 } = options;
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<GlobalSearchResult[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const latestRequestId = useRef(0);

  const trimmed = query.trim();
  const meetsMinLength = trimmed.length >= minLength;

  useEffect(() => {
    if (!meetsMinLength) {
      latestRequestId.current += 1;
      return undefined;
    }

    const requestId = ++latestRequestId.current;
    const timeout = setTimeout(async () => {
      setIsLoading(true);
      try {
        const { data } = await api.get<GlobalSearchResult[] | { results: GlobalSearchResult[] }>('/games/global-search/', {
          params: { q: trimmed },
        });
        if (latestRequestId.current === requestId) {
          setResults(unwrapList(data).slice(0, 6));
        }
      } catch (error) {
        console.error('Global search failed:', error);
        if (latestRequestId.current === requestId) {
          setResults([]);
        }
      } finally {
        if (latestRequestId.current === requestId) {
          setIsLoading(false);
        }
      }
    }, debounceMs);

    return () => clearTimeout(timeout);
  }, [meetsMinLength, trimmed, debounceMs]);

  return {
    query,
    setQuery,
    results: meetsMinLength ? results : [],
    isLoading: meetsMinLength ? isLoading : false,
  };
}
