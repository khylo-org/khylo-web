import React, { useEffect, type FC } from 'react';

import { KhyloProfilePicker } from '../profiles/KhyloProfilePicker';
import { KhyloSignInAnotherDevice } from '../signin/KhyloSignInAnotherDevice';
import { KhyloSearchPalette } from './KhyloSearchPalette';
import { closeShellDialog, openShellDialog, useShellDialog } from './shellDialogs';

const isTyping = () => {
    const el = document.activeElement as HTMLElement | null;
    return Boolean(el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable));
};

/** Search, "Who's watching?" and Sign in another device, over whatever page is open. Ctrl K or / opens search. */
export const KhyloShellDialogs: FC = () => {
    const dialog = useShellDialog();

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            const wantsSearch = ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') || (e.key === '/' && !isTyping());
            if (!wantsSearch) return;
            e.preventDefault();
            openShellDialog('search');
        };
        window.addEventListener('keydown', onKey);
        return () => {
            window.removeEventListener('keydown', onKey);
            closeShellDialog();
        };
    }, []);

    return (
        <>
            {dialog === 'search' && <KhyloSearchPalette onClose={closeShellDialog} />}
            {dialog === 'profiles' && <KhyloProfilePicker onClose={closeShellDialog} />}
            <KhyloSignInAnotherDevice open={dialog === 'another-device'} onClose={closeShellDialog} />
        </>
    );
};
