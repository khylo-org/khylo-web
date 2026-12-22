// The windows any part of the shell can open: search, "Who's watching?" and Sign in another device.
// A tiny store, so the sidebar, the top strip and the search list can all open the same one.
import { useEffect, useState } from 'react';

export type ShellDialog = 'search' | 'profiles' | 'another-device';

let current: ShellDialog | null = null;
let searchText = '';
const listeners = new Set<(d: ShellDialog | null) => void>();

export function openShellDialog(dialog: ShellDialog | null): void {
    current = dialog;
    for (const l of listeners) l(dialog);
}

/** Opens search with words already in it. */
export function openSearch(text: string): void {
    searchText = text;
    openShellDialog('search');
}

/** The words search was opened with, once. */
export function takeSearchText(): string {
    const text = searchText;
    searchText = '';
    return text;
}

export const closeShellDialog = () => openShellDialog(null);

export function useShellDialog(): ShellDialog | null {
    const [ dialog, setDialog ] = useState(current);
    useEffect(() => {
        listeners.add(setDialog);
        setDialog(current);
        return () => {
            listeners.delete(setDialog);
        };
    }, []);
    return dialog;
}
