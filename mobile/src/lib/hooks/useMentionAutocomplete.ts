import { useCallback, useEffect, useMemo, useState } from 'react';

import api, { unwrapList } from '@/lib/api';
import { User } from '@/types';

interface MentionMatch {
  query: string;
  startIndex: number;
  endIndex: number;
}

export interface TextSelection {
  start: number;
  end: number;
}

interface UseMentionAutocompleteOptions {
  value: string;
  selection: TextSelection;
  onChange: (newValue: string, newSelection: TextSelection) => void;
}

interface UseMentionAutocompleteResult {
  suggestions: User[];
  isLoading: boolean;
  // True whenever the dropdown should render — mirrors web's own
  // `!mentionMatch || (suggestions.length === 0 && !isLoading)` gate.
  isActive: boolean;
  insertMention: (user: User) => void;
}

// Port of web's MentionAutocomplete.tsx, converted into a real hook (Faz 3 decision 15) —
// the web version is a default-exported "component" that's actually called as a plain
// function (`MentionAutocomplete({...})`) inside the parent's render body and never
// returns JSX itself, just `{handleKeyDown, renderSuggestions}`; useState/useEffect still
// work because it's invoked unconditionally on every render, same hook-order guarantee a
// real hook gets. That pattern has no RN equivalent reason to exist here, so this is a
// normal hook from the start. Keyboard arrow-key/Tab navigation through the list is
// dropped — there's no physical keyboard driving a mobile composer, suggestions are
// tapped directly (same simplification already applied to this project's other pickers).
export function useMentionAutocomplete({ value, selection, onChange }: UseMentionAutocompleteOptions): UseMentionAutocompleteResult {
  // Derived, not state-via-effect: it's a pure function of value+cursor, so recomputing it
  // on render avoids the extra render a `useState`+`useEffect` pair would otherwise cause
  // (react-hooks/set-state-in-effect — web's original didn't have to care about this).
  const mentionMatch = useMemo<MentionMatch | null>(() => {
    const cursorPos = selection.start;
    const textBeforeCursor = value.slice(0, cursorPos);
    const match = textBeforeCursor.match(/@([a-zA-Z0-9_-]*)$/);
    if (!match) return null;
    return { query: match[1], startIndex: cursorPos - match[0].length, endIndex: cursorPos };
  }, [value, selection.start]);

  const [rawSuggestions, setRawSuggestions] = useState<User[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  // Fetch user suggestions for the current query, debounced. Every setState call here
  // runs inside the setTimeout callback, not synchronously in the effect body, so this
  // doesn't trip the same rule the derivation above sidesteps.
  useEffect(() => {
    if (!mentionMatch) return;

    let isMounted = true;
    const fetchSuggestions = async () => {
      setIsLoading(true);
      try {
        const { data } = await api.get('/users/', { params: { search: mentionMatch.query, page_size: 5 } });
        if (isMounted) {
          setRawSuggestions(unwrapList<User>(data).slice(0, 5));
        }
      } catch {
        if (isMounted) setRawSuggestions([]);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    const timer = setTimeout(fetchSuggestions, 150);
    return () => {
      isMounted = false;
      clearTimeout(timer);
    };
    // Keyed on the query text alone, not the whole mentionMatch object — moving the
    // cursor within the same @query reuses the debounced suggestions instead of
    // re-fetching on every caret shift (mirrors web's own eslint-disabled dependency).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mentionMatch?.query]);

  // Gated here, not reset via effect+setState: once the @query disappears, rawSuggestions
  // may still hold the last fetch's results for a moment, but nothing reads them because
  // mentionMatch is already null.
  const suggestions = mentionMatch ? rawSuggestions : [];

  const insertMention = useCallback(
    (userToInsert: User) => {
      if (!mentionMatch) return;

      const before = value.slice(0, mentionMatch.startIndex);
      const after = value.slice(mentionMatch.endIndex);
      const insertedText = `@${userToInsert.username} `;
      const newCursorPos = before.length + insertedText.length;

      // No manual "close the dropdown" state to clear — the new value no longer ends in
      // "@query", so mentionMatch recomputes to null on the next render by itself.
      onChange(before + insertedText + after, { start: newCursorPos, end: newCursorPos });
    },
    [mentionMatch, value, onChange]
  );

  return {
    suggestions,
    isLoading,
    isActive: !!mentionMatch && (suggestions.length > 0 || isLoading),
    insertMention,
  };
}
