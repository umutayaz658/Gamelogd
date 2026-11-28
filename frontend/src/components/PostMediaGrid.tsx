import { X } from 'lucide-react';

export interface GridMediaItem {
    url: string;
    type?: 'image' | 'video';
}

interface PostMediaGridProps {
    items: GridMediaItem[];
    // Index into the FULL items array (not just the up-to-4 slice actually rendered).
    onItemClick?: (index: number) => void;
    // Smaller max-heights for quote-repost embeds and message-bubble previews.
    compact?: boolean;
    // Shows a remove (X) button on each cell — used by composer attachment previews.
    editable?: boolean;
    onRemove?: (index: number) => void;
    className?: string;
    // Stacks a 2-up video pair into one full-width column instead of side-by-side.
    // Opt-in, not width-based: the normal post card (feed, profile, any viewport) always
    // wants the side-by-side Twitter grid, matching the mobile app and desktop — only the
    // Reply/Quote modal's narrow, fixed-width embed passes this, see PostMediaGrid's own
    // comment below for why that one specifically needs it.
    stackVideoPairs?: boolean;
}

/**
 * Twitter-standard media grid: 1 image keeps its own aspect ratio (capped height,
 * centered); 2/3/4 images share one fixed-height box so cells are rectangles, not
 * independently-square tiles; 5+ reuses the 4-cell layout with a "+N" overlay on the
 * last cell. Used everywhere a post's images are shown — main feed cards, quote/repost
 * embeds, and message-bubble previews — so all of them stay visually in sync.
 */
export default function PostMediaGrid({ items, onItemClick, compact = false, editable = false, onRemove, className = '', stackVideoPairs = false }: PostMediaGridProps) {
    if (items.length === 0) return null;

    if (items.length === 1) {
        const item = items[0];
        const maxH = compact ? 'max-h-[380px]' : 'max-h-[512px]';
        return (
            <div className={`rounded-xl overflow-hidden border border-zinc-800 bg-black flex items-center justify-center relative ${maxH} ${className}`}>
                {item.type === 'video' ? (
                    // Always controls, even in composer preview — editable mode used to
                    // disable them (controls={!editable}), leaving an attached video
                    // completely unplayable until after posting. Twitter/X let you scrub
                    // and preview an attachment before sending; the remove (X) button
                    // below is a separate overlay, so this doesn't conflict with it.
                    <video
                        src={item.url}
                        controls
                        className={`w-full ${maxH} object-cover`}
                        onClick={(e) => e.stopPropagation()}
                    />
                ) : (
                    <img
                        src={item.url}
                        alt="Post media"
                        className={`w-full ${maxH} object-cover ${!editable ? 'cursor-pointer hover:opacity-95 transition-opacity' : ''}`}
                        onClick={(e) => {
                            if (editable) return;
                            e.stopPropagation();
                            onItemClick?.(0);
                        }}
                    />
                )}
                {editable && (
                    <button
                        onClick={(e) => { e.stopPropagation(); onRemove?.(0); }}
                        className="absolute top-2 right-2 bg-black/60 hover:bg-black/80 text-white p-1 rounded-full z-10 transition-colors"
                    >
                        <X className="h-4 w-4" />
                    </button>
                )}
            </div>
        );
    }

    const count = items.length;
    const visible = items.slice(0, 4);
    // minmax(0, 1fr) (Tailwind's grid-rows-N) is load-bearing, not cosmetic: without it
    // a row defaults to grid-auto-rows: auto, and a <video> child's percentage height
    // can't resolve against that indefinite row size, so the browser falls back to the
    // video's own intrinsic aspect ratio to size the row instead — the row (and the cell
    // inside it) blow up to match the video's native aspect (e.g. a 720x1280 clip at
    // ~320px wide demands ~570px of row height), get silently clipped by this grid's own
    // overflow-hidden, and only the top sliver of the frame — with the native controls
    // bar pushed below the visible area — ever shows. grid-rows-N pins every row to this
    // container's own fixed height instead.
    //
    // A 2-up video pair has a second problem even once sized correctly: each cell is only
    // ~half the card's width, and Chrome's native <video controls> bar silently folds
    // fullscreen (and then play) into a "..." overflow button once the element gets this
    // narrow — confirmed by testing the exact pixel widths live, nothing in the public
    // controls/controlsList API can keep it expanded. The normal post card is wide enough
    // on every real layout (mobile web, desktop, and this matches the mobile app, which
    // never stacks) that this doesn't bite there, so it stays side-by-side there. Only the
    // Reply/Quote modal's embed is narrow enough on every viewport (it's a fixed, capped
    // modal width, not a responsive card) to hit this — that one case opts in via
    // `stackVideoPairs`, stacking the pair into one full-width column so each half clears
    // the ~220px native-controls collapse point.
    const hasVideo = visible.some((item) => item.type === 'video');
    const stacked = count === 2 && hasVideo && stackVideoPairs;
    const heightClass = stacked
        ? (compact ? 'h-[26rem]' : 'h-[30rem]')
        : (compact ? 'h-56 sm:h-72' : 'h-64 sm:h-80');
    const gridColsClass = stacked ? 'grid-cols-1' : 'grid-cols-2';
    const gridRowsClass = stacked ? 'grid-rows-2' : count === 2 ? 'grid-rows-1' : 'grid-rows-2';

    return (
        <div className={`grid gap-0.5 rounded-xl overflow-hidden border border-zinc-800 ${heightClass} ${gridColsClass} ${gridRowsClass} ${className}`}>
            {visible.map((item, index) => (
                <div
                    key={index}
                    className={`relative bg-black ${count === 3 && index === 0 ? 'row-span-2' : ''}`}
                >
                    {item.type === 'video' ? (
                        <video
                            src={item.url}
                            controls
                            className="w-full h-full object-cover"
                            onClick={(e) => e.stopPropagation()}
                        />
                    ) : (
                        <img
                            src={item.url}
                            alt={`Post media ${index + 1}`}
                            className={`w-full h-full object-cover ${!editable ? 'cursor-pointer hover:opacity-90 transition-opacity' : ''}`}
                            onClick={(e) => {
                                if (editable) return;
                                e.stopPropagation();
                                onItemClick?.(index);
                            }}
                        />
                    )}
                    {index === 3 && count > 4 && (
                        <div className="absolute inset-0 bg-black/60 flex items-center justify-center text-white font-bold text-xl backdrop-blur-sm pointer-events-none">
                            {['+', count - 4].join('')}
                        </div>
                    )}
                    {editable && (
                        <button
                            onClick={(e) => { e.stopPropagation(); onRemove?.(index); }}
                            className="absolute top-1.5 right-1.5 bg-black/60 hover:bg-black/80 text-white p-1 rounded-full z-10 transition-colors"
                        >
                            <X className="h-3.5 w-3.5" />
                        </button>
                    )}
                </div>
            ))}
        </div>
    );
}
