import { useEffect, useRef, useSyncExternalStore } from 'react';

/**
 * The page name and a small play button in the top bar, once a music page's header has scrolled away (Spotify's sticky
 * bar). A page says what to show; the top bar draws it.
 */

export interface MusicBarTitle {
    title: string;
    playing: boolean;
    onPlay: () => void;
}

let current: MusicBarTitle | null = null;
const listeners = new Set<() => void>();

const set = (next: MusicBarTitle | null) => {
    current = next;
    listeners.forEach(listener => {
        listener();
    });
};

const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
};

const getSnapshot = () => current;

/** For the top bar: what to show, or null. */
export function useMusicBarTitle(): MusicBarTitle | null {
    return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

// The header is about this tall: past it, the name moves into the bar
const SHOW_AFTER = 330;

/** For a page: shows its name in the top bar once the window has scrolled past its header. */
export function useStickyMusicTitle(title: string | null | undefined, playing: boolean, onPlay: () => void) {
    const latest = useRef({ title, playing, onPlay });
    latest.current = { title, playing, onPlay };

    useEffect(() => {
        let shown = false;
        const update = () => {
            const { title: name, playing: isPlaying, onPlay: play } = latest.current;
            const want = Boolean(name) && window.scrollY > SHOW_AFTER;
            if (want) {
                shown = true;
                set({ title: name!, playing: isPlaying, onPlay: play });
            } else if (shown) {
                shown = false;
                set(null);
            }
        };
        update();
        window.addEventListener('scroll', update, { passive: true });
        return () => {
            window.removeEventListener('scroll', update);
            set(null);
        };
    }, []);

    // The play glyph follows the player while the bar is showing
    useEffect(() => {
        if (current && title) set({ title, playing, onPlay });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [ title, playing ]);
}
