import { useEffect, useRef, useState } from 'react';

/**
 * Draws a long list a part at a time, so a library of thousands opens at once: more is added as its end comes near.
 * Put `endRef` on an empty element after the list. A different `resetKey` (another sort, another category) starts over.
 */
export const useGrowingList = <T>(items: T[], resetKey: string, step = 120) => {
    const endRef = useRef<HTMLDivElement>(null);
    const [ grown, setGrown ] = useState({ key: resetKey, count: step });
    const count = grown.key === resetKey ? grown.count : step;
    const hasMore = count < items.length;

    useEffect(() => {
        const end = endRef.current;
        if (!end || !hasMore) return;
        const observer = new IntersectionObserver(entries => {
            if (entries.some(e => e.isIntersecting)) setGrown({ key: resetKey, count: count + step });
        }, { rootMargin: '1200px' });
        observer.observe(end);
        return () => observer.disconnect();
    }, [ count, hasMore, resetKey, step ]);

    return { shown: hasMore ? items.slice(0, count) : items, endRef };
};
