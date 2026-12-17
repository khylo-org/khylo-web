/** Lower case, with punctuation as spaces, so "Spider-Man" and "spider man" are the same words. */
const words = (text?: string | null) => (text ?? '').toLowerCase().replace(/[\s\-–—_:;,.()[\]'"“”‘’&/!?]+/g, ' ').trim();

/** How close a name is to what was typed: 0 exactly it, 1 starts with it, 2 a word in it does, 3 anything else. */
export const closeness = (name: string | null | undefined, term: string): number => {
    const typed = words(term);
    const text = words(name);
    if (!typed) return 3;
    if (text === typed) return 0;
    if (text.startsWith(typed)) return 1;
    return text.includes(` ${typed}`) ? 2 : 3;
};

interface Named {
    Name?: string | null;
    ProductionYear?: number | null;
}

/** The closest names first; equally close ones in release order, so a franchise reads from the first film on. */
export const orderResults = <T extends Named>(items: readonly T[], term: string): T[] => {
    const year = (item: T) => item.ProductionYear ?? Number.MAX_SAFE_INTEGER;
    return [ ...items ].sort((a, b) => closeness(a.Name, term) - closeness(b.Name, term) || year(a) - year(b));
};

/** The kind of thing holding the closest name comes first, so an artist called exactly what was typed tops the list. */
export const orderGroups = <T extends Named, G extends { items: T[] }>(groups: readonly G[], term: string): G[] => {
    const best = (group: G) => Math.min(...group.items.map(item => closeness(item.Name, term)));
    return groups
        .filter(group => group.items.length > 0)
        .sort((a, b) => best(a) - best(b));
};
