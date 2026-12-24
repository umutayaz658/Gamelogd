import { useEffect, useRef, useState } from 'react';

import api, { unwrapList } from '@/lib/api';
import { Organisation, Project, User } from '@/types';

export type EntitySearchFilter = 'users' | 'organisations' | 'projects';
export type EntityResult = User | Organisation | Project;

const ENDPOINTS: Record<EntitySearchFilter, string> = {
  users: '/users/',
  organisations: '/organisations/',
  projects: '/projects/',
};

interface UseEntitySearchResult {
  query: string;
  setQuery: (q: string) => void;
  filter: EntitySearchFilter;
  setFilter: (f: EntitySearchFilter) => void;
  results: EntityResult[];
  isLoading: boolean;
}

// Generalizes useGameSearch.ts's stale-request-guard pattern across the three entity
// types web's SidebarSearch.tsx searches (never games — that's useGameSearch's own
// domain, kept separate on both platforms, see Faz 4 plan decision 1). Same 300ms
// debounce and 3-character threshold as web, and the same leading-`@` strip (so pasting
// a handle like "@umut" searches "umut").
export function useEntitySearch(): UseEntitySearchResult {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<EntitySearchFilter>('users');
  const [results, setResults] = useState<EntityResult[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const latestRequestId = useRef(0);

  const cleanQuery = query.startsWith('@') ? query.slice(1) : query;
  const meetsMinLength = cleanQuery.trim().length >= 3;

  useEffect(() => {
    if (!meetsMinLength) {
      latestRequestId.current += 1;
      return undefined;
    }

    const requestId = ++latestRequestId.current;
    const timeout = setTimeout(async () => {
      setIsLoading(true);
      try {
        const { data } = await api.get<EntityResult[] | { results: EntityResult[] }>(ENDPOINTS[filter], {
          params: { search: cleanQuery.trim() },
        });
        if (latestRequestId.current === requestId) {
          setResults(unwrapList(data));
        }
      } catch (error) {
        console.error('Entity search failed:', error);
        if (latestRequestId.current === requestId) {
          setResults([]);
        }
      } finally {
        if (latestRequestId.current === requestId) {
          setIsLoading(false);
        }
      }
    }, 300);

    return () => clearTimeout(timeout);
  }, [meetsMinLength, cleanQuery, filter]);

  // Switching filters clears stale results from the previous type immediately (matches
  // web's own setFilterType handlers, which call setResults([]) in the same click) —
  // otherwise the old type's rows stay on screen captioned as the new type until the
  // fresh request resolves.
  const setFilterAndClear = (f: EntitySearchFilter) => {
    setFilter(f);
    setResults([]);
  };

  return {
    query,
    setQuery,
    filter,
    setFilter: setFilterAndClear,
    results: meetsMinLength ? results : [],
    isLoading: meetsMinLength ? isLoading : false,
  };
}
