import React, { useEffect, useRef, useState, type FC } from 'react';
import { useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import classNames from 'classnames';
import SearchIcon from '@mui/icons-material/Search';
import MenuIcon from '@mui/icons-material/Menu';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import NotificationsNoneOutlined from '@mui/icons-material/NotificationsNoneOutlined';
import NotificationsActiveOutlined from '@mui/icons-material/NotificationsActiveOutlined';

import { useApi } from 'hooks/useApi';
import UserAvatar from 'components/UserAvatar';
import { isKhyloDesktop } from 'utils/khyloDesktop';
import { MusicTopBarTitle } from '../music/MusicTopBarTitle';
import { KhyloHandoff } from './KhyloHandoff';
import { KhyloNotificationCenter } from './KhyloNotificationCenter';
import { KhyloProfileMenu } from './KhyloProfileMenu';
import { KhyloWindowControls, windowDragHandlers } from './KhyloWindowControls';
import { openShellDialog } from './shellDialogs';
import './KhyloTopBar.scss';

const SEARCH_KEYS = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘ K' : 'Ctrl K';

// The strip turns from clear to solid over this much scrolling, on pages whose artwork runs underneath it
const SOLID_AFTER = 240;

/** Where this tab is in its own history, so Back and Forward are only lit when they lead somewhere. */
const useHistorySteps = () => {
    const { key } = useLocation();
    const type = useNavigationType();
    const furthest = useRef(0);
    const [ steps, setSteps ] = useState({ back: false, forward: false });

    useEffect(() => {
        const at = (window.history.state as { idx?: number } | null)?.idx ?? 0;
        furthest.current = type === 'PUSH' ? at : Math.max(furthest.current, at);
        setSteps({ back: at > 0, forward: at < furthest.current });
    }, [ key, type ]);

    return steps;
};

export interface KhyloTopBarProps {
    /** The page's artwork runs underneath: start clear, and turn solid as the page scrolls */
    isOverArt: boolean;
    /** Phones: opens the sidebar */
    onMenu?: () => void;
}

/** The slim strip along the top of every page: back and forward, then search, your other devices and notifications. */
export const KhyloTopBar: FC<KhyloTopBarProps> = ({ isOverArt, onMenu }) => {
    const { user } = useApi();
    const navigate = useNavigate();
    const steps = useHistorySteps();
    const barRef = useRef<HTMLElement>(null);
    const profileRef = useRef<HTMLDivElement>(null);
    const [ isNotifOpen, setIsNotifOpen ] = useState(false);
    const [ unreadCount, setUnreadCount ] = useState(0);
    const [ isProfileOpen, setIsProfileOpen ] = useState(false);

    useEffect(() => {
        const bar = barRef.current;
        if (!bar) return;
        const onScroll = () => {
            const solid = isOverArt ? Math.min(1, window.scrollY / SOLID_AFTER) : 1;
            bar.style.setProperty('--khylo-bar-solid', solid.toFixed(3));
        };
        onScroll();
        window.addEventListener('scroll', onScroll, { passive: true });
        return () => window.removeEventListener('scroll', onScroll);
    }, [isOverArt]);

    useEffect(() => {
        if (!isProfileOpen) return;
        const onDown = (e: MouseEvent) => {
            if (!profileRef.current?.contains(e.target as Node)) setIsProfileOpen(false);
        };
        document.addEventListener('mousedown', onDown);
        return () => document.removeEventListener('mousedown', onDown);
    }, [isProfileOpen]);

    return (
        <header ref={barRef} className={classNames('khylo-topbar', { 'khylo-topbar--windowed': isKhyloDesktop() })} {...windowDragHandlers()}>
            {onMenu ? (
                <button type='button' className='khylo-topbar__btn' onClick={onMenu} aria-label='Open the menu'>
                    <MenuIcon />
                </button>
            ) : (
                <div className='khylo-topbar__steps'>
                    <button type='button' className='khylo-topbar__btn' onClick={() => navigate(-1)} disabled={!steps.back} title='Back' aria-label='Back'>
                        <ArrowBackIcon />
                    </button>
                    <button type='button' className='khylo-topbar__btn' onClick={() => navigate(1)} disabled={!steps.forward} title='Forward' aria-label='Forward'>
                        <ArrowForwardIcon />
                    </button>
                </div>
            )}

            {/* A music page's name, once its header has scrolled away */}
            <MusicTopBarTitle />
            <div className='khylo-topbar__space' />

            <button type='button' className='khylo-topbar__search' onClick={() => openShellDialog('search')} aria-label='Search or go anywhere'>
                <SearchIcon />
                <span>Search or go anywhere</span>
                <kbd>{SEARCH_KEYS}</kbd>
            </button>

            {/* Move what's playing between your devices */}
            <KhyloHandoff />

            <div className='khylo-topbar__pop'>
                <button
                    type='button'
                    className={classNames('khylo-topbar__btn', { 'khylo-topbar__btn--open': isNotifOpen })}
                    title='Notifications'
                    aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} new` : 'Notifications'}
                    onClick={() => setIsNotifOpen(open => !open)}
                >
                    {unreadCount > 0 ? <NotificationsActiveOutlined /> : <NotificationsNoneOutlined />}
                    {unreadCount > 0 && <span className='khylo-topbar__dot' />}
                </button>
                <KhyloNotificationCenter isOpen={isNotifOpen} onClose={() => setIsNotifOpen(false)} onUnreadCountChange={setUnreadCount} />
            </div>

            {/* On phones the sidebar is tucked away, so you are up here too */}
            {onMenu && (
                <div className='khylo-topbar__pop' ref={profileRef}>
                    <button
                        type='button'
                        className='khylo-topbar__person'
                        onClick={() => setIsProfileOpen(open => !open)}
                        aria-haspopup='menu'
                        aria-expanded={isProfileOpen}
                        aria-label='Your account'
                    >
                        <UserAvatar user={user} size={32} />
                    </button>
                    {isProfileOpen && (
                        <div className='khylo-topbar__menu'>
                            <KhyloProfileMenu onDone={() => setIsProfileOpen(false)} />
                        </div>
                    )}
                </div>
            )}

            {isKhyloDesktop() && <KhyloWindowControls />}
        </header>
    );
};
