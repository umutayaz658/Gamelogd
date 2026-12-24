import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import type { SyntheticEvent } from "react";

export function cn(...inputs: ClassValue[]) {
    return twMerge(clsx(inputs));
}

/**
 * Returns the backend base URL (without /api suffix).
 * Uses NEXT_PUBLIC_API_URL env, stripping /api if present.
 */
export function getApiBase(): string {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000/api';
    return apiUrl.replace(/\/api\/?$/, '');
}

/**
 * Resolves any media URL (cover images, avatars, screenshots) to a full absolute URL.
 * Handles: full URLs, relative paths, localhost→production replacement.
 */
export function getMediaUrl(path: string | null | undefined): string | null {
    if (!path) return null;

    // Already a full URL
    if (path.startsWith('http')) {
        let url = path;
        // Force HTTPS for Cloudinary
        if (url.startsWith('http://res.cloudinary.com')) {
            url = url.replace('http://', 'https://');
        }
        // Replace hardcoded localhost with actual backend base
        if (url.includes('localhost:8000') || url.includes('127.0.0.1:8000')) {
            const apiBase = getApiBase();
            url = url.replace(/https?:\/\/(localhost|127\.0\.0\.1):8000/g, apiBase);
        }
        return url;
    }

    // Filesystem path (should never happen but defensive)
    if (path.includes('\\')) {
        console.error('Detected filesystem path:', path);
        return null;
    }

    // Relative path — prepend backend base
    const cleanPath = path.startsWith('/') ? path : `/${path}`;
    return `${getApiBase()}${cleanPath}`;
}

/**
 * next/image's optimizer runs server-side (inside the Next.js process, proxied through
 * Vercel's /_next/image in production) and fetches the original image itself before serving
 * an optimized version. Two cases where that's actively harmful rather than just unnecessary:
 *
 * - Local Docker dev: the *frontend* container tries to reach `localhost:8000`, which resolves
 *   to itself, not the backend container, and always fails (shows as a broken image). Real
 *   deployments serve media from Cloudinary/a public domain, which the optimizer can reach
 *   fine, so this only ever matches in the local dev case.
 * - getImageUrl()'s no-avatar fallback (ui-avatars.com initials / placehold.co placeholder):
 *   Vercel's image-optimizer proxy caches its response PER SOURCE URL, including error
 *   responses — a URL first requested before a host was added to next.config's
 *   images.remotePatterns keeps serving that stale 400 indefinitely after the config is fixed,
 *   even though the exact same host works fine for every URL requested for the first time
 *   after the fix. Since these are already tiny, on-the-fly-generated fallback images with
 *   nothing to gain from Next's resize/optimize pipeline, routing them through the browser
 *   directly (like a plain <img> would) sidesteps that whole caching failure mode for good —
 *   this is what made one avatarless user's posts show a broken image while every other
 *   avatarless user's posts (and that same user's own profile page, which uses a plain <img>)
 *   rendered the initials fallback fine.
 */
export function isUnreachableForImageOptimizer(url: string): boolean {
    return /^https?:\/\/(localhost|127\.0\.0\.1):/.test(url)
        // RFC1918 private ranges: dev backend echoes back whatever Host header the
        // originating request used (e.g. a LAN IP), which Next's image optimizer then
        // refuses to proxy-fetch as a private-IP SSRF risk.
        || /^https?:\/\/(10\.|172\.(1[6-9]|2\d|3[01])\.|192\.168\.)/.test(url)
        || /^https:\/\/(ui-avatars\.com|placehold\.co)\//.test(url);
}

export const getImageUrl = (path: string | null | undefined, name?: string) => {
    const resolved = getMediaUrl(path);
    if (resolved) return resolved;

    // Fallback: Use Name for Avatar
    if (name) {
        return `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=random&color=fff`;
    }

    // Final Fallback: Generic Placeholder
    return "https://placehold.co/400x600?text=No+Image";
};

/** Shown in place of a game cover whose URL fails to load (e.g. a stale/404ing CDN link). */
export const GAME_COVER_FALLBACK = "https://placehold.co/400x600?text=No+Image";

/**
 * onError handler for plain <img> game covers: swaps to a placeholder once, so a broken
 * source (a cover URL that no longer resolves) shows a graceful fallback instead of the
 * browser's broken-image icon, without looping if the placeholder itself ever failed to load.
 */
export function handleGameCoverError(e: SyntheticEvent<HTMLImageElement>) {
    const img = e.currentTarget;
    if (img.src === GAME_COVER_FALLBACK) return;
    img.onerror = null;
    img.src = GAME_COVER_FALLBACK;
}

export interface AuthorDisplay {
    type: 'user' | 'organisation' | 'project';
    name: string;
    slug: string | number;
    avatar: string | null;
    is_verified?: boolean;
}

/**
 * Resolves the identity a post/quote should be displayed under: `author_details`
 * (project/organisation identity, set server-side) when present, else the raw
 * posting user. Centralizes the fallback so every quote/repost preview honors the
 * same identity instead of each caller re-deriving (and potentially forgetting) it.
 */
export function resolveAuthorDisplay(item: {
    author_details?: AuthorDisplay | null;
    user: { real_name?: string; username: string; avatar?: string | null };
}): AuthorDisplay {
    return item.author_details || {
        type: 'user',
        name: item.user.real_name || item.user.username,
        slug: item.user.username,
        avatar: item.user.avatar ?? null,
        is_verified: false,
    };
}

const MONTHS_BY_LANG: Record<string, string[]> = {
    english: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
    turkish: ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'],
    spanish: ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'],
    french: ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'],
    german: ['Jan.', 'Feb.', 'März', 'Apr.', 'Mai', 'Juni', 'Juli', 'Aug.', 'Sep.', 'Okt.', 'Nov.', 'Dez.'],
};

/** Twitter-style absolute date+time for a post's own detail/thread page, e.g. "17:54 · Sep 5, 2026". */
export function getAbsoluteDateTime(timestamp: string | Date, lang: string = 'English'): string {
    const date = new Date(timestamp);
    const hh = String(date.getHours()).padStart(2, '0');
    const mm = String(date.getMinutes()).padStart(2, '0');
    const months = MONTHS_BY_LANG[lang.toLowerCase()] || MONTHS_BY_LANG.english;
    return `${hh}:${mm} · ${months[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`;
}

export function getRelativeTime(timestamp: string | Date, lang: string = 'English'): string {
    const date = new Date(timestamp);
    const now = new Date();
    const diffInSeconds = Math.floor((now.getTime() - date.getTime()) / 1000);
    
    const l = lang.toLowerCase();
    const isTurkish = l === 'turkish' || l === 'tr';
    const isSpanish = l === 'spanish' || l === 'es';
    const isFrench = l === 'french' || l === 'fr';
    const isGerman = l === 'german' || l === 'de';

    if (diffInSeconds < 60) {
        if (isTurkish) return `${diffInSeconds}sn`;
        if (isSpanish) return `${diffInSeconds}s`;
        if (isFrench) return `${diffInSeconds}s`;
        if (isGerman) return `${diffInSeconds}s`;
        return `${diffInSeconds}s`;
    }
    const diffInMinutes = Math.floor(diffInSeconds / 60);
    if (diffInMinutes < 60) {
        if (isTurkish) return `${diffInMinutes}dk`;
        if (isSpanish) return `${diffInMinutes}m`;
        if (isFrench) return `${diffInMinutes}m`;
        if (isGerman) return `${diffInMinutes}m`;
        return `${diffInMinutes}m`;
    }
    const diffInHours = Math.floor(diffInMinutes / 60);
    if (diffInHours < 24) {
        if (isTurkish) return `${diffInHours}sa`;
        if (isSpanish) return `${diffInHours}h`;
        if (isFrench) return `${diffInHours}h`;
        if (isGerman) return `${diffInHours}std`;
        return `${diffInHours}h`;
    }
    const diffInDays = Math.floor(diffInHours / 24);
    if (diffInDays < 7) {
        if (isTurkish) return `${diffInDays}g`;
        if (isSpanish) return `${diffInDays}d`;
        if (isFrench) return `${diffInDays}j`;
        if (isGerman) return `${diffInDays}t`;
        return `${diffInDays}d`;
    }
    const diffInWeeks = Math.floor(diffInDays / 7);
    if (diffInWeeks < 4) {
        if (isTurkish) return `${diffInWeeks}hf`;
        if (isSpanish) return `${diffInWeeks}sem`;
        if (isFrench) return `${diffInWeeks}sem`;
        if (isGerman) return `${diffInWeeks}w`;
        return `${diffInWeeks}w`;
    }
    const diffInMonths = Math.floor(diffInDays / 30);
    if (diffInMonths < 12) {
        if (isTurkish) return `${diffInMonths}ay`;
        if (isSpanish) return `${diffInMonths}mes`;
        if (isFrench) return `${diffInMonths}mois`;
        if (isGerman) return `${diffInMonths}mon`;
        return `${diffInMonths}mo`;
    }
    const diffInYears = Math.floor(diffInDays / 365);
    if (isTurkish) return `${diffInYears}y`;
    if (isSpanish) return `${diffInYears}a`;
    if (isFrench) return `${diffInYears}an`;
    if (isGerman) return `${diffInYears}j`;
    return `${diffInYears}y`;
}

/**
 * Twitter-style poll countdown ("5h left" / "5sa kaldı"). Mirrors getRelativeTime's day/hour/
 * minute bucketing but counts down instead of up, and returns null once the deadline has passed
 * — the caller (poll UI) shows "Final results" instead in that case rather than a negative time.
 */
export function getTimeRemaining(expiresAt: string | Date, lang: string = 'English'): string | null {
    const diffInSeconds = Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000);
    if (diffInSeconds <= 0) return null;

    const l = lang.toLowerCase();
    const isTurkish = l === 'turkish' || l === 'tr';
    const isSpanish = l === 'spanish' || l === 'es';
    const isFrench = l === 'french' || l === 'fr';
    const isGerman = l === 'german' || l === 'de';

    const diffInMinutes = Math.floor(diffInSeconds / 60);
    if (diffInMinutes < 60) {
        const n = Math.max(diffInMinutes, 1);
        if (isTurkish) return `${n}dk kaldı`;
        if (isSpanish) return `Queda ${n}m`;
        if (isFrench) return `${n}m restantes`;
        if (isGerman) return `noch ${n}m`;
        return `${n}m left`;
    }
    const diffInHours = Math.floor(diffInMinutes / 60);
    if (diffInHours < 24) {
        if (isTurkish) return `${diffInHours}sa kaldı`;
        if (isSpanish) return `Quedan ${diffInHours}h`;
        if (isFrench) return `${diffInHours}h restantes`;
        if (isGerman) return `noch ${diffInHours}std`;
        return `${diffInHours}h left`;
    }
    const diffInDays = Math.floor(diffInHours / 24);
    if (isTurkish) return `${diffInDays}g kaldı`;
    if (isSpanish) return `Quedan ${diffInDays}d`;
    if (isFrench) return `${diffInDays}j restants`;
    if (isGerman) return `noch ${diffInDays}t`;
    return `${diffInDays}d left`;
}

/**
 * Compacts large counts the way Twitter does (1234 -> "1.2K", 2500000 -> "2.5M").
 * Numbers under 1000 are shown as-is.
 */
export function formatCount(count: number): string {
    if (count < 1000) return String(count);
    if (count < 1_000_000) {
        return `${(count / 1000).toFixed(1).replace(/\.0$/, '')}K`;
    }
    return `${(count / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
}

/** "@" is not translatable — kept as a plain function so it's usable outside JSX too. */
export function formatHandle(username: string): string {
    return `@${username}`;
}

/** Parentheses are not translatable — kept as a plain function for the same reason. */
export function wrapInParens(value: string | number): string {
    return `(${value})`;
}

/**
 * Shared 0-10 rating → color scale used everywhere a numeric rating is shown
 * (log/review creation, review cards, game average rating): <5 red, <8 yellow, >=8 emerald.
 */
export function getRatingTextClass(value: number): string {
    if (value < 5.0) return 'text-red-500';
    if (value < 8.0) return 'text-yellow-500';
    return 'text-emerald-500';
}

export function getRatingColor(value: number): string {
    if (value < 5.0) return '#ef4444'; // red-500
    if (value < 8.0) return '#eab308'; // yellow-500
    return '#10b981'; // emerald-500
}
