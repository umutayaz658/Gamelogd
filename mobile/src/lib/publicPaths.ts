/**
 * Mirrors the shape/philosophy of frontend/src/lib/publicPaths.ts (default-deny content,
 * explicit allow-list via RESERVED_TOP_LEVEL_SEGMENTS + PUBLIC_USERNAME_SUFFIXES) but
 * scoped to the routes that actually exist in this phase. Mobile has no /home vs / split
 * (see Faz 1 plan decision 2: '/' is the one entry point, anon or authed). Extend
 * RESERVED_TOP_LEVEL_SEGMENTS/PUBLIC_CONTENT_PREFIXES/PUBLIC_USERNAME_SUFFIXES as later
 * phases ship more screens whose content should be anonymous-browsable (e.g. once
 * messages/notifications/settings gain dynamic sub-paths that could collide with a
 * [username]-shaped first segment).
 */

export const AUTH_ONLY_PATHS = ['/login', '/register', '/verify-email'];

// Top-level static route segments that are NOT the [username] dynamic profile route.
const RESERVED_TOP_LEVEL_SEGMENTS = ['login', 'register', 'verify-email', 'explore', 'news', 'games', 'bookmarks', 'messages', 'organisations', 'projects', 'developer'];

// Faz 6: organisation/project profiles and the IGDB-studio developer page are all
// public on web (no middleware.ts auth gate on any of them) — same here. EXCEPT their
// `/dashboard` subroute (member-only management UI reached via the "Manage" button),
// matching web's own publicPaths.ts exactly — see the `!pathname.endsWith('/dashboard')`
// check below.
const PUBLIC_CONTENT_PREFIXES = ['/explore', '/news', '/games', '/organisations', '/projects', '/developer'];

// Shapes under the [username] catch-most segment that are public/indexable this phase.
// /status/[id] and /review/[id] (post/review detail) are public — matches web's own
// PUBLIC_USERNAME_SUFFIXES exactly (Faz 3 decision 2). Their /quotes sub-route is
// deliberately NOT added here: `[^/]+` only matches up to the id, not an extra segment
// after it, so `/status/123/quotes` already falls through to the normal auth-only
// behavior without any extra exclusion logic — same as web's middleware.ts.
const PUBLIC_USERNAME_SUFFIXES = [/^$/, /^\/games$/, /^\/status\/[^/]+$/, /^\/review\/[^/]+$/];

export function isAuthOnlyPath(pathname: string): boolean {
    return AUTH_ONLY_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));
}

function isPublicContentPath(pathname: string): boolean {
    if (pathname === '/') return true;

    if (PUBLIC_CONTENT_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))) {
        return !pathname.endsWith('/dashboard');
    }

    const segments = pathname.split('/').filter(Boolean);
    const firstSegment = segments[0];
    if (firstSegment && !RESERVED_TOP_LEVEL_SEGMENTS.includes(firstSegment)) {
        const rest = `/${segments.slice(1).join('/')}`.replace(/\/$/, '');
        return PUBLIC_USERNAME_SUFFIXES.some((re) => re.test(rest));
    }

    return false;
}

/** True if this path is reachable (renders content, no login redirect) with no auth token. */
export function isPublicBrowsablePath(pathname: string): boolean {
    return isAuthOnlyPath(pathname) || isPublicContentPath(pathname);
}
