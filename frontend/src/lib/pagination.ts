// LinkedIn-style sliding-window page-number list: always shows page 1 and the last page,
// plus a window of (current-1, current, current+1) that actually SLIDES as current
// changes — the previous version bucketed current into static "near start"/"near end"
// zones that stayed frozen on the same numbers while paging through them (e.g. pages
// 1-3 all rendered the same "1 2 3 ... N"). A gap of exactly one page shows that page's
// own number instead of '...' (showing '...' for a single skipped page wastes the same
// width without saving anything). Shared by every paginated list (Developer page's games
// grid, News) on both web and its mobile view — see mobile/src/lib/pagination.ts for the
// native app's identical copy.
export function getCompactPageNumbers(current: number, total: number): (number | string)[] {
    if (total <= 0) return [];
    if (total === 1) return [1];

    const siblingCount = 1;
    const left = Math.max(2, current - siblingCount);
    const right = Math.min(total - 1, current + siblingCount);

    const pages: (number | string)[] = [1];

    if (left > 3) {
        pages.push('...');
    } else if (left === 3) {
        pages.push(2);
    }

    for (let i = left; i <= right; i++) pages.push(i);

    if (right < total - 2) {
        pages.push('...');
    } else if (right === total - 2) {
        pages.push(total - 1);
    }

    pages.push(total);
    return pages;
}
