"use client";

import { useEffect, useMemo, useRef, useState } from 'react';
import { Ban, Dumbbell, Flag, Lightbulb, Pizza, Plane, Search, Smile, Trees, Users, type LucideIcon } from 'lucide-react';
import { useTranslation } from '@/lib/useTranslation';
import emojiCategories from '@/lib/emojiData.json';

// Mirrors mobile/src/components/composer/EmojiPicker.tsx's design exactly (search bar +
// category tabs + plain grid, no preview bar, no "powered by" footer) instead of
// emoji-picker-react's own desktop-oriented look — this is the version used wherever web's
// mobile view docks an emoji panel below the composer in place of the keyboard, so it has
// to read as the same control as the native app's, not a second, unrelated design.
// `emojiData.json` is rn-emoji-keyboard's own bundled dataset (the same one the native
// picker uses, via its `emojisByCategory`) copied in as a plain JSON file — that package
// itself can't be imported on web (its entrypoint pulls in react-native), but this one
// asset has no such dependency.

interface EmojiEntry {
    emoji: string;
    name: string;
    keywords?: string[];
}

interface EmojiCategory {
    title: string;
    data: EmojiEntry[];
}

const CATEGORIES = emojiCategories as EmojiCategory[];

const CATEGORY_ICONS: Partial<Record<string, LucideIcon>> = {
    smileys_emotion: Smile,
    people_body: Users,
    animals_nature: Trees,
    food_drink: Pizza,
    travel_places: Plane,
    activities: Dumbbell,
    objects: Lightbulb,
    symbols: Ban,
    flags: Flag,
};

const MAX_SEARCH_RESULTS = 100;

interface MobileEmojiPickerProps {
    onSelected: (emoji: string) => void;
}

export default function MobileEmojiPicker({ onSelected }: MobileEmojiPickerProps) {
    const { t } = useTranslation();
    const [activeCategory, setActiveCategory] = useState(0);
    const [search, setSearch] = useState('');
    const gridRef = useRef<HTMLDivElement>(null);

    const results = useMemo<EmojiEntry[]>(() => {
        const query = search.trim().toLowerCase();
        if (!query) return CATEGORIES[activeCategory]?.data ?? [];

        const matches: EmojiEntry[] = [];
        for (const category of CATEGORIES) {
            for (const emoji of category.data) {
                if (emoji.name.toLowerCase().includes(query) || emoji.keywords?.some((k) => k.toLowerCase().includes(query))) {
                    matches.push(emoji);
                    if (matches.length >= MAX_SEARCH_RESULTS) return matches;
                }
            }
        }
        return matches;
    }, [activeCategory, search]);

    useEffect(() => {
        gridRef.current?.scrollTo({ top: 0 });
    }, [activeCategory, search]);

    return (
        <div className="flex h-full flex-col bg-zinc-900">
            {/* Same markup/classNames as GifPicker.tsx's search row on purpose — matches the
                native app's own picker, which does the same for the same reason. */}
            <div className="relative mx-4 mt-4 mb-3">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
                <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={t('searchEmoji')}
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 py-2 pl-10 pr-4 text-sm text-zinc-200 focus:outline-none"
                />
            </div>

            {!search.trim() && (
                <div className="flex border-b border-zinc-800 bg-zinc-900">
                    {CATEGORIES.map((category, index) => {
                        const Icon = CATEGORY_ICONS[category.title] ?? Smile;
                        const active = index === activeCategory;
                        return (
                            <button
                                key={category.title}
                                type="button"
                                onClick={() => setActiveCategory(index)}
                                className={`flex-1 flex items-center justify-center py-2 ${active ? 'border-b-2 border-emerald-500' : ''}`}
                            >
                                <Icon size={16} color={active ? '#10b981' : '#71717a'} />
                            </button>
                        );
                    })}
                </div>
            )}

            <div ref={gridRef} className="flex-1 overflow-y-auto">
                <div className="grid grid-cols-7 p-1.5">
                    {results.map((item, index) => (
                        <button
                            key={`${item.name}-${index}`}
                            type="button"
                            onClick={() => onSelected(item.emoji)}
                            className="flex items-center justify-center"
                            style={{ height: 40 }}
                        >
                            <span style={{ fontSize: 22 }}>{item.emoji}</span>
                        </button>
                    ))}
                </div>
            </div>
        </div>
    );
}
