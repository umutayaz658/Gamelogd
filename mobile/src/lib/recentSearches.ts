import AsyncStorage from '@react-native-async-storage/async-storage';

import { GlobalSearchResult } from '@/types';

const STORAGE_KEY = 'gamelogd_recent_searches';
const MAX_ITEMS = 5;

// Mobile equivalent of Navbar.tsx's `addToRecent`/`localStorage` pair — same key name, same
// shape (the full result item plus its `result_type`), same dedupe-by-id+type-then-unshift,
// same 5-item cap. Backed by AsyncStorage (device-persistent) instead of the DOM API.
export async function getRecentSearches(): Promise<GlobalSearchResult[]> {
  try {
    const stored = await AsyncStorage.getItem(STORAGE_KEY);
    return stored ? (JSON.parse(stored) as GlobalSearchResult[]) : [];
  } catch (error) {
    console.error('Failed to read recent searches:', error);
    return [];
  }
}

export async function addRecentSearch(item: GlobalSearchResult): Promise<GlobalSearchResult[]> {
  try {
    const existing = await getRecentSearches();
    const deduped = existing.filter((r) => !(r.id === item.id && r.result_type === item.result_type));
    const next = [item, ...deduped].slice(0, MAX_ITEMS);
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    return next;
  } catch (error) {
    console.error('Failed to save recent search:', error);
    return getRecentSearches();
  }
}
