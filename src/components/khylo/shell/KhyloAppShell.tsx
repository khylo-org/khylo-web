import React, { useCallback, useEffect, useState, type FC, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import classNames from 'classnames';
import { bindResumeRefreshOnPlaybackStop } from '../home/resumeRefresh';
import { KhyloNavRail } from './KhyloNavRail';
import { KhyloTopBar } from './KhyloTopBar';
import { KhyloMusicModeContext } from './KhyloMusicModeContext';
import { useLibraryAutoRefresh } from './useLibraryAutoRefresh';
import { KhyloMusicSidebar } from '../music/KhyloMusicSidebar';
import { KhyloMetadataEditorHost } from '../metadata/KhyloMetadataEditor';
import { KhyloMusicOverlays } from '../music/KhyloMusicOverlays';
import { isKhyloDesktop, markWhosWatchingDone, needsWhosWatching } from 'utils/khyloDesktop';
import { useApi } from 'hooks/useApi';
import { KhyloProfilePicker } from '../profiles/KhyloProfilePicker';
import { KhyloAmbientWindow } from '../desktop/KhyloAmbientWindow';
import { KhyloHoverPreviewHost, closePreview } from '../desktop/KhyloHoverPreview';
import { KhyloCardMenuHost, closeCardMenu } from '../desktop/KhyloCardMenu';
import { pointAt } from '../desktop/pointer';
import '../desktop/KhyloDesktop.scss';
import { KhyloResizeEdges, KhyloWindowControls, windowDragHandlers } from './KhyloWindowControls';
import './KhyloAppShell.scss';
import 'styles/khyloDesktopPlayer.scss';

export interface KhyloAppShellProps {
    children?: ReactNode;
}

const FULLSCREEN_ROUTES = ['/video', '/playback', '/login', '/selectserver', '/addserver', '/invite', '/signin', '/forgotpassword', '/forgotpasswordpin'];

// Pages whose artwork runs edge to edge under the (transparent) top bar
const FULL_BLEED_ROUTES = ['/home', '/details'];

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

    // Inside the Khylo Windows app the top bar carries the navigation, so there is no side rail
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

    const [ isPinned, setIsPinned ] = useState(() => {
        try {
            return localStorage.getItem('khylo_nav_pinned') === 'true';
        } catch {
            return false;
        }
    });

    const handleTogglePin = () => {
        setIsPinned(prev => {
            const next = !prev;
            try {
                localStorage.setItem('khylo_nav_pinned', String(next));
            } catch {
                // ignore
            }
            return next;
        });
    };

    const isVideoRoute = location.pathname === '/video' || location.pathname.startsWith('/video/');
    const isFullBleed = FULL_BLEED_ROUTES.includes(location.pathname);

    // The music view swaps the app rail for its own sidebar (see KhyloMusicModeContext)
    const [ isMusicMode, setIsMusicMode ] = useState(false);

    // Leaving the music section (and its album, artist and playlist pages) puts the app rail back
    const { pathname } = location;
    // A new page starts with nothing pointed at and no preview or menu left open
    useEffect(() => {
        if (!isDesktop) return;
        pointAt(null);
        closePreview();
        closeCardMenu();
    }, [ pathname, isDesktop ]);

    useEffect(() => {
        const inMusicRoutes = pathname === '/music' || pathname.startsWith('/music/') || pathname === '/details';
        if (!inMusicRoutes) setIsMusicMode(false);
    }, [pathname]);

    return (
        <KhyloMusicModeContext.Provider value={setIsMusicMode}>
            <div
                className={classNames('khylo-shell', {
                    'khylo-shell--pinned': isPinned,
                    'khylo-shell--fullscreen': isFullscreen,
                    'khylo-shell--video': isVideoRoute,
                    'khylo-shell--music': isMusicMode,
                    'khylo-shell--desktop': isDesktop
                })}
            >
                {/* Windows app: the window takes its colour from the artwork you point at */}
                {isDesktop && !isVideoRoute && <KhyloAmbientWindow />}

                {/* Left Navigation Rail (Spec 10-14); hidden by CSS on wide screens while Music is open */}
                {!isFullscreen && !isDesktop && <KhyloNavRail isPinned={isPinned} onTogglePin={handleTogglePin} />}

                {/* Music sidebar: drawn here, outside the page, so it stays put as music pages change */}
                {!isFullscreen && isMusicMode && <KhyloMusicSidebar />}

                {/* Main Area: Top Bar + Content (Spec 10, 15) */}
                <div className={classNames('khylo-shell__main', { 'khylo-shell__main--fullscreen': isFullscreen })}>
                    {!isFullscreen && <KhyloTopBar />}
                    <main
                        className={classNames('khylo-shell__content', {
                            'khylo-shell__content--fullscreen': isFullscreen,
                            'khylo-shell__content--video': isVideoRoute,
                            // Music pages sit below the top bar in their own panel, even on /details
                            'khylo-shell__content--bleed': isFullBleed && !isMusicMode
                        })}
                        id='khyloMainContent'
                    >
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
                {isDesktop && <KhyloHoverPreviewHost />}
                {isDesktop && <KhyloCardMenuHost />}
                <KhyloMetadataEditorHost />
                {/* Playlist picker, playlist dialog and short messages, for every music button in the app */}
                <KhyloMusicOverlays />
            </div>
        </KhyloMusicModeContext.Provider>
    );
};
