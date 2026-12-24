import AsyncStorage from '@react-native-async-storage/async-storage';

import { EntitySearchFilter } from '@/lib/hooks/useEntitySearch';

export interface RecentEntitySearch {
  id: number;
  type: EntitySearchFilter;
  name: string;
  subtext: string;
  avatar: string | null;
  href: string;
}

// Deliberately its own key, not web's shared 'gamelogd_recent_searches' — on web that
// key is also written by Navbar's unrelated game/company search (different item shape
// entirely: result_type/title/cover_image vs this file's type/name/avatar/href), so the
// two lists already silently corrupt each other there. Not a visual difference (Kural 1
// is about what's rendered, not this), and not worth reproducing a pre-existing bug.
const STORAGE_KEY = 'gamelogd_recent_entity_searches';
const MAX_ITEMS = 5;

export async function getRecentEntitySearches(): Promise<RecentEntitySearch[]> {
  try {
    const stored = await AsyncStorage.getItem(STORAGE_KEY);
    return stored ? (JSON.parse(stored) as RecentEntitySearch[]) : [];
  } catch (error) {
    console.error('Failed to read recent entity searches:', error);
    return [];
  }
}

export async function addRecentEntitySearch(item: RecentEntitySearch): Promise<RecentEntitySearch[]> {
  try {
    const existing = await getRecentEntitySearches();
    const deduped = existing.filter((r) => !(r.id === item.id && r.type === item.type));
    const next = [item, ...deduped].slice(0, MAX_ITEMS);
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    return next;
  } catch (error) {
    console.error('Failed to save recent entity search:', error);
    return getRecentEntitySearches();
  }
}

export async function clearRecentEntitySearches(): Promise<void> {
  try {
    await AsyncStorage.removeItem(STORAGE_KEY);
  } catch (error) {
    console.error('Failed to clear recent entity searches:', error);
  }
}
