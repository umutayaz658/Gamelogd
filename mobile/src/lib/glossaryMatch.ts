// Port of frontend/src/components/localisation/glossaryMatch.ts, verbatim (pure JS, no DOM
// dependency) — whole-word, Unicode-aware glossary term matching, advisory only (never blocks
// a submission).

export interface GlossaryLockMatch {
  term: string;
  locked: string;
}

interface GlossaryTermLike {
  term: string;
  translations: Record<string, string>;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const patternCache = new Map<string, RegExp>();
const PATTERN_CACHE_MAX = 2000;

function wholeWordPattern(term: string): RegExp {
  let pattern = patternCache.get(term);
  if (!pattern) {
    pattern = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(term)}(?![\\p{L}\\p{N}])`, 'iu');
    if (patternCache.size >= PATTERN_CACHE_MAX) patternCache.clear();
    patternCache.set(term, pattern);
  }
  return pattern;
}

export function containsWholeWord(haystack: string, needle: string): boolean {
  const trimmed = needle.trim();
  if (!trimmed || !haystack) return false;
  return wholeWordPattern(trimmed).test(haystack);
}

export function matchGlossaryLocks(baseText: string, glossary: GlossaryTermLike[], language: string): GlossaryLockMatch[] {
  if (!baseText || !language) return [];
  const matches: GlossaryLockMatch[] = [];
  for (const term of glossary) {
    const locked = term.translations[language];
    if (!locked) continue;
    if (containsWholeWord(baseText, term.term)) matches.push({ term: term.term, locked });
  }
  return matches;
}
