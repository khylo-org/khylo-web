// What the mouse is resting on. The page behind takes a soft colour from it.
// A tiny shared store, so any card can set it and the colour can follow it without passing props around.
import { useEffect, useState } from 'react';
import type { BaseItemDto } from '@khylo/sdk/lib/generated-client/models/base-item-dto';

/** A real mouse or trackpad: previews and right-click menus are for those, never for a finger. */
export const hasMouse = () => window.matchMedia('(hover: hover) and (pointer: fine)').matches;

type Listener<T> = (value: T) => void;

function createStore<T>(initial: T) {
    let value = initial;
    const listeners = new Set<Listener<T>>();
    return {
        get: () => value,
        set: (next: T) => {
            if (next === value) return;
            value = next;
            for (const l of listeners) l(next);
        },
        use: (): T => {
            const [ state, setState ] = useState(value);
            useEffect(() => {
                listeners.add(setState);
                setState(value);
                return () => {
                    listeners.delete(setState);
                };
            }, []);
            return state;
        }
    };
}

const pointed = createStore<BaseItemDto | null>(null);
const pageArt = createStore<string | null>(null);

let clearTimer: ReturnType<typeof setTimeout> | undefined;

/** The card under the mouse. Leaving a card lets it go after a moment, unless another card is pointed at first. */
export function pointAt(item: BaseItemDto | null): void {
    if (clearTimer) clearTimeout(clearTimer);
    clearTimer = undefined;
    if (item && pointed.get()?.Id === item.Id) return;
    pointed.set(item);
}

export function letGoSoon(delayMs = 1400): void {
    if (clearTimer) clearTimeout(clearTimer);
    clearTimer = setTimeout(() => pointed.set(null), delayMs);
}

export const usePointedItem = pointed.use;

/** A page's own artwork (a title page's backdrop), used for the colour behind the page when nothing is pointed at. */
export const setPageArt = (url: string | null) => pageArt.set(url);
export const usePageArt = pageArt.use;
