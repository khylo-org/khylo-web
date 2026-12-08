import React, { useEffect, useMemo, useRef, useState, type FC } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import classNames from 'classnames';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { getUserViewApi } from '@khylo/sdk/lib/utils/api/user-view-api';

import { useApi } from 'hooks/useApi';
import { useLiveChannelsEnabled } from 'components/khylo/live/useLiveChannelsEnabled';
import { MY_STUFF_ITEMS, getLibraryRoute } from './KhyloNavRail';
import './KhyloDesktopNav.scss';

interface Tab {
    id: string;
    label: string;
    path: string;
}

// Home and Khylo TV, then this many libraries in the pill; the rest go under More
const MAX_LIBRARY_TABS = 5;

/**
 * The Windows app's navigation: plain text tabs beside the logo (Home, Khylo TV and the libraries), with the rest
 * under More. Built from the user's own libraries, the same way as the web app's side rail.
 */
export const KhyloDesktopNav: FC = () => {
    const location = useLocation();
    const navigate = useNavigate();
    const { api, user } = useApi();
    const userId = user?.Id;
    const isLiveEnabled = useLiveChannelsEnabled();
    const [ isMoreOpen, setIsMoreOpen ] = useState(false);
    const moreRef = useRef<HTMLDivElement>(null);

    // Same query key as the side rail, so both share one request
    const { data: userViews } = useQuery({
        queryKey: ['KhyloUserLibraries', userId],
        queryFn: async () => {
            if (!api || !userId) return [];
            const res = await getUserViewApi(api).getUserViews({ userId });
            return res.data.Items || [];
        },
        enabled: Boolean(api && userId)
    });

    const { tabs, moreLibraries } = useMemo(() => {
        const main: Tab[] = [{ id: 'home', label: 'Home', path: '/home' }];
        // Hidden only once the server says it's off, so the tab doesn't flicker in on load
        if (isLiveEnabled !== false) main.push({ id: 'live', label: 'Khylo TV', path: '/live' });

        const libraries: Tab[] = (userViews || [])
            .filter(v => v.CollectionType?.toLowerCase() !== 'playlists' && v.Id && v.Name)
            .map(v => ({ id: `lib-${v.Id}`, label: v.Name || '', path: getLibraryRoute(v) }));

        return {
            tabs: [ ...main, ...libraries.slice(0, MAX_LIBRARY_TABS) ],
            moreLibraries: libraries.slice(MAX_LIBRARY_TABS)
        };
    }, [ userViews, isLiveEnabled ]);

    const isActive = (path: string) => {
        const [ itemPathname, itemSearch ] = path.split(/[?#]/);
        if (location.pathname !== itemPathname) return false;
        if (itemPathname === '/home') {
            const search = path.includes('?') ? path.slice(path.indexOf('?')) : '';
            const hash = path.includes('#') ? path.slice(path.indexOf('#')) : '';
            if (search) return location.search.includes(search.slice(1));
            if (hash) return location.hash === hash;
            return !location.search.includes('tab=') && !location.hash;
        }
        const wanted = itemSearch ? new URLSearchParams(itemSearch).get('topParentId') : null;
        const current = new URLSearchParams(location.search).get('topParentId');
        return wanted ? current === wanted : !current;
    };

    const moreItems = [ ...moreLibraries, ...MY_STUFF_ITEMS.map(i => ({ id: i.id, label: i.label, path: i.path })) ];
    const isMoreActive = moreItems.some(i => isActive(i.path));

    useEffect(() => {
        if (!isMoreOpen) return;
        const close = (e: MouseEvent) => {
            if (moreRef.current && !moreRef.current.contains(e.target as Node)) setIsMoreOpen(false);
        };
        document.addEventListener('mousedown', close);
        return () => document.removeEventListener('mousedown', close);
    }, [isMoreOpen]);

    const go = (path: string) => {
        setIsMoreOpen(false);
        if (path.startsWith('/home#')) {
            const target = path.substring(6);
            navigate('/home');
            setTimeout(() => document.getElementById(target)?.scrollIntoView({ behavior: 'smooth' }), 50);
            return;
        }
        navigate(path);
    };

    return (
        <nav className='khylo-desktop-nav' aria-label='Main navigation'>
            {tabs.map(tab => (
                <button
                    key={tab.id}
                    type='button'
                    className={classNames('khylo-desktop-nav__tab', { 'khylo-desktop-nav__tab--active': isActive(tab.path) })}
                    onClick={() => go(tab.path)}
                    aria-current={isActive(tab.path) ? 'page' : undefined}
                >
                    {tab.label}
                </button>
            ))}
            <div className='khylo-desktop-nav__more' ref={moreRef}>
                <button
                    type='button'
                    className={classNames('khylo-desktop-nav__tab', { 'khylo-desktop-nav__tab--active': isMoreActive })}
                    onClick={() => setIsMoreOpen(o => !o)}
                    aria-haspopup='true'
                    aria-expanded={isMoreOpen}
                >
                    More
                    <ExpandMoreIcon className='khylo-desktop-nav__chevron' />
                </button>
                {isMoreOpen && (
                    <div className='khylo-desktop-nav__menu' role='menu'>
                        {moreLibraries.map(item => (
                            <button key={item.id} type='button' role='menuitem' className='khylo-desktop-nav__menu-item' onClick={() => go(item.path)}>
                                {item.label}
                            </button>
                        ))}
                        {moreLibraries.length > 0 && <div className='khylo-desktop-nav__menu-divider' />}
                        {MY_STUFF_ITEMS.map(item => (
                            <button key={item.id} type='button' role='menuitem' className='khylo-desktop-nav__menu-item' onClick={() => go(item.path)}>
                                {item.icon}
                                <span>{item.label}</span>
                            </button>
                        ))}
                    </div>
                )}
            </div>
        </nav>
    );
};
