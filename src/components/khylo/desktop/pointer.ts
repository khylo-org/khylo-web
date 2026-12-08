// Khylo Windows app: what the mouse is resting on. The window takes its colour from it, and Home's big title shows it.
// A tiny shared store, so any card can set it and the backdrop and hero can follow it without passing props around.
import { useEffect, useState } from 'react';
import type { BaseItemDto } from '@khylo/sdk/lib/generated-client/models/base-item-dto';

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

/** A page's own artwork (a title page's backdrop), used for the window colour when nothing is pointed at. */
export const setPageArt = (url: string | null) => pageArt.set(url);
export const usePageArt = pageArt.use;
