/**
 * Sent on `document` when a React page is on screen, so the page router (`appRouter`) knows a move to it has
 * finished. The old pages say so with `viewshow`; React pages use this instead, because the old pages' other
 * `viewshow` listeners (header, theme, tabs) must not run for them.
 */
export const PAGE_SHOWN_EVENT = 'khylo-pageshown';
