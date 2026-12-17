import React, { useCallback, useEffect, useState, type FC, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import useMediaQuery from '@mui/material/useMediaQuery';
import classNames from 'classnames';
import { bindResumeRefreshOnPlaybackStop } from '../home/resumeRefresh';
import { KhyloNavRail } from './KhyloNavRail';
import { KhyloTopBar } from './KhyloTopBar';
import { useLibraryAutoRefresh } from './useLibraryAutoRefresh';
import { KhyloMetadataEditorHost } from '../metadata/KhyloMetadataEditor';
import { KhyloMusicOverlays } from '../music/KhyloMusicOverlays';
import { KhyloPlayerBar } from '../music/KhyloPlayerBar';
import { KhyloNowPlaying } from '../music/KhyloNowPlaying';
import { MusicMenuHost } from '../music/MusicMenu';
import { useMusicStatus } from '../music/musicPlayer';
import { isKhyloDesktop, markWhosWatchingDone, needsWhosWatching } from 'utils/khyloDesktop';
import { useApi } from 'hooks/useApi';
import { KhyloProfilePicker } from '../profiles/KhyloProfilePicker';
import { KhyloAmbientWindow } from '../desktop/KhyloAmbientWindow';
import { hasMouse, pointAt } from '../desktop/pointer';
import { KhyloHoverPreviewHost, closePreview } from '../desktop/KhyloHoverPreview';
import { KhyloCardMenuHost, closeCardMenu } from '../desktop/KhyloCardMenu';
import { KhyloResizeEdges, KhyloWindowControls, windowDragHandlers } from './KhyloWindowControls';
import { KhyloShellDialogs } from './KhyloShellDialogs';
import { KhyloSettingsNav, SETTINGS_ROUTES } from '../settings/KhyloSettingsNav';
import '../ui/typography.scss';
import '../ui/spinner.scss';
import './KhyloAppShell.scss';

export interface KhyloAppShellProps {
    children?: ReactNode;
}

const FULLSCREEN_ROUTES = ['/video', '/playback', '/login', '/selectserver', '/addserver', '/invite', '/signin', '/forgotpassword', '/forgotpasswordpin'];

const FOLDED_KEY = 'khylo_sidebar_folded';

// Pages whose artwork runs edge to edge under the (transparent) top bar (music pages draw their colour wash there)
const FULL_BLEED_ROUTES = ['/home', '/details', '/music'];

export const KhyloAppShell: FC<KhyloAppShellProps> = ({ children }) => {
    const location = useLocation();

    useEffect(() => {
        bindResumeRefreshOnPlaybackStop();
    }, []);

    // New libraries and new media show up in an open page by themselves
    useLibraryAutoRefresh();

    // Pages outside this shell's markup (the player, dialogs) style themselves for the Windows app from this class
    useEffect(() => {
        if (isKhyloDesktop()) document.documentElement.classList.add('khylo-desktop');
    }, []);

    const isDesktop = isKhyloDesktop();

    const isFullscreen = FULLSCREEN_ROUTES.some(r => location.pathname === r || location.pathname.startsWith(`${r}/`));

    // The Windows app opens on "Who's watching?" each time it starts, so a family PC never opens in someone else's profile
    const { user } = useApi();
    const [ isWhosWatchingOpen, setIsWhosWatchingOpen ] = useState(() => isDesktop && needsWhosWatching());
    const showWhosWatching = isWhosWatchingOpen && Boolean(user) && !isFullscreen;
    const closeWhosWatching = useCallback(() => {
        markWhosWatchingDone();
        setIsWhosWatchingOpen(false);
    }, []);

    // The sidebar: full names, or icons only when you fold it (remembered) or the window is narrow; phones get it as a drawer
    const isPhone = useMediaQuery('(max-width: 768px)');
    const isNarrow = useMediaQuery('(max-width: 1100px)');
    const [ isFolded, setIsFolded ] = useState(() => localStorage.getItem(FOLDED_KEY) === 'true');
    const [ isDrawerOpen, setIsDrawerOpen ] = useState(false);
    const canFold = !isNarrow;
    const isSlim = !isPhone && (isNarrow || isFolded);

    const toggleFold = useCallback(() => {
        setIsFolded(folded => {
            localStorage.setItem(FOLDED_KEY, String(!folded));
            return !folded;
        });
    }, []);

    useEffect(() => {
        if (!canFold || isFullscreen) return;
        const onKey = (e: KeyboardEvent) => {
            const el = document.activeElement as HTMLElement | null;
            if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'b' || el?.isContentEditable) return;
            e.preventDefault();
            toggleFold();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [ canFold, isFullscreen, toggleFold ]);

    const isVideoRoute = location.pathname === '/video' || location.pathname.startsWith('/video/');
    const isFullBleed = FULL_BLEED_ROUTES.includes(location.pathname);
    const isSettings = SETTINGS_ROUTES.includes(location.pathname);

    const { pathname } = location;
    const openDrawer = useCallback(() => setIsDrawerOpen(true), []);
    const closeDrawer = useCallback(() => setIsDrawerOpen(false), []);

    // The floating music bar: while a song is loaded, pages keep their last row clear of it
    const music = useMusicStatus();
    const showMusicBar = Boolean(music.item) && !isFullscreen;
    // A new page starts with nothing pointed at and no preview or menu left open
    useEffect(() => {
        pointAt(null);
        closePreview();
        closeCardMenu();
        setIsDrawerOpen(false);
    }, [ pathname, location.search ]);

    return (
        <div
            className={classNames('khylo-shell', {
                'khylo-shell--slim': isSlim,
                'khylo-shell--fullscreen': isFullscreen,
                'khylo-shell--video': isVideoRoute,
                'khylo-shell--player': showMusicBar,
                'khylo-shell--desktop': isDesktop
            })}
        >
            {/* The page takes a soft colour from the artwork you point at */}
            {!isFullscreen && hasMouse() && <KhyloAmbientWindow />}
            {!isFullscreen && (
                <KhyloNavRail
                    slim={isSlim}
                    canFold={canFold}
                    onFold={toggleFold}
                    isDrawer={isPhone}
                    isOpen={isDrawerOpen}
                    onClose={closeDrawer}
                />
            )}

            <div className={classNames('khylo-shell__main', { 'khylo-shell__main--fullscreen': isFullscreen })}>
                {!isFullscreen && <KhyloTopBar isOverArt={isFullBleed} onMenu={isPhone ? openDrawer : undefined} />}
                <main
                    className={classNames('khylo-shell__content', {
                        'khylo-shell__content--fullscreen': isFullscreen,
                        'khylo-shell__content--video': isVideoRoute,
                        'khylo-shell__content--bleed': isFullBleed,
                        'khylo-shell__content--settings': isSettings
                    })}
                    id='khyloMainContent'
                >
                    {isSettings && <KhyloSettingsNav />}
                    {children}
                </main>
            </div>
            {/* Windows app pages with no top bar (sign-in and the like) keep the window buttons and a strip to move the window */}
            {showWhosWatching && <KhyloProfilePicker startup onClose={closeWhosWatching} />}
            {isDesktop && ((isFullscreen && !isVideoRoute) || showWhosWatching) && (
                <>
                    <div className='khylo-shell__drag-strip' {...windowDragHandlers()} />
                    <KhyloWindowControls floating />
                </>
            )}
            {isDesktop && <KhyloResizeEdges />}
            {/* A card grows into a preview when the mouse rests on it; right-click opens its menu */}
            <KhyloHoverPreviewHost />
            <KhyloCardMenuHost />
            {!isFullscreen && <KhyloShellDialogs />}
            <KhyloMetadataEditorHost />
            {/* Playlist picker, playlist dialog and short messages, for every music button in the app */}
            <KhyloMusicOverlays />
            {/* The floating player bar, Now Playing over the whole window, and the right-click menu for music */}
            {showMusicBar && <KhyloPlayerBar />}
            <KhyloNowPlaying />
            <MusicMenuHost />
        </div>
    );
};
