"use client";

import { useState, useEffect } from 'react';
import { Search, Loader2 } from 'lucide-react';
import { useTranslation } from '@/lib/useTranslation';

interface GifPickerProps {
    onSelected: (gifUrl: string) => void;
    // Drops this component's own margin/background/border/padding for callers that
    // already provide their own shell (e.g. the desktop message composer's popover,
    // matching the bare look of the emoji picker sitting right next to it).
    bare?: boolean;
    // Mirrors mobile/src/components/composer/GifPicker.tsx's own `docked` prop: fills its
    // parent edge-to-edge (no floating-card border/shadow/rounded corners/fixed size) but
    // keeps its own bg-zinc-900 + p-4, same as the native app's docked panel — distinct
    // from `bare`, which drops that background/padding too because the desktop popover's
    // own shell already supplies it.
    docked?: boolean;
}

export default function GifPicker({ onSelected, bare = false, docked = false }: GifPickerProps) {
    const { t } = useTranslation();
    const [gifs, setGifs] = useState<any[]>([]);
    const [loading, setLoading] = useState(false);
    const [search, setSearch] = useState('');

    // My GIPHY API KEY
    const API_KEY = 'vLVdert2GbNDdzJVGOKqb8hRjXTCA2mo';

    useEffect(() => {
        const fetchGifs = async () => {
            setLoading(true);
            try {
                // Fetch Trending if search is empty, otherwise Search
                const endpoint = search
                    ? `https://api.giphy.com/v1/gifs/search?api_key=${API_KEY}&q=${search}&limit=20&rating=g`
                    : `https://api.giphy.com/v1/gifs/trending?api_key=${API_KEY}&limit=20&rating=g`;

                const res = await fetch(endpoint);
                const data = await res.json();
                setGifs(data.data);
            } catch (error) {
                console.error("Error fetching GIFs:", error);
            } finally {
                setLoading(false);
            }
        };

        // Debounce: Wait 500ms after typing stops to save API calls
        const timeoutId = setTimeout(() => {
            fetchGifs();
        }, 500);

        return () => clearTimeout(timeoutId);
    }, [search]);

    const rootClassName = docked
        ? 'bg-zinc-900 p-4 w-full h-full flex flex-col'
        : bare
            ? 'w-full'
            : 'mt-4 bg-zinc-900 border border-zinc-800 rounded-xl p-4 w-full animate-in fade-in zoom-in-95 duration-200';

    return (
        <div className={rootClassName}>
            {/* Search Bar */}
            <div className={`relative ${docked ? 'mb-3 flex-shrink-0' : 'mb-4'}`}>
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-zinc-500" />
                <input
                    type="text"
                    placeholder={t('searchGifs')}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-lg pl-10 pr-4 py-2 text-sm text-zinc-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500/50 transition-all"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                />
            </div>

            {/* Grid — 4 cols/taller in `bare` mode to match the desktop message composer's
                emoji popover (380px total incl. search bar); 3 cols/300px elsewhere
                (PostComposer, ReplyModal, MessagesDrawer), unchanged from before. Docked
                mode fills whatever's left of the parent's own fixed height instead of
                capping its own max-height, same as native's flex-1 FlatList. */}
            <div className={`grid gap-2 custom-scrollbar ${
                docked ? 'grid-cols-3 flex-1 overflow-y-auto' : bare ? 'grid-cols-4 max-h-[280px] overflow-y-auto pr-1' : 'grid-cols-3 max-h-[300px] overflow-y-auto pr-1'
            }`}>
                {loading ? (
                    <div className={`${bare ? 'col-span-4' : 'col-span-3'} flex justify-center py-8`}>
                        <Loader2 className="h-6 w-6 animate-spin text-emerald-500" />
                    </div>
                ) : (
                    gifs.map((gif) => (
                        <button
                            key={gif.id}
                            onClick={() => onSelected(gif.images.original.url)}
                            className="relative aspect-square rounded-lg overflow-hidden hover:ring-2 hover:ring-emerald-500 transition-all group"
                        >
                            <img
                                src={gif.images.fixed_height_small.url}
                                alt={gif.title}
                                className="w-full h-full object-cover"
                            />
                            <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors" />
                        </button>
                    ))
                )}
            </div>

            <div className={`text-[10px] text-zinc-600 text-center ${docked ? 'mt-2 flex-shrink-0' : 'mt-2'}`}>
                {t('poweredByGiphy')}
            </div>
        </div>
    );
}
