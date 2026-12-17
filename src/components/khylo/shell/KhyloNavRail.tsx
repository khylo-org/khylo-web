import React, { useEffect, useRef, useState, type FC } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import classNames from 'classnames';
import MenuOpenIcon from '@mui/icons-material/MenuOpen';
import MenuIcon from '@mui/icons-material/Menu';
import SettingsOutlined from '@mui/icons-material/SettingsOutlined';
import AdminPanelSettingsOutlined from '@mui/icons-material/AdminPanelSettingsOutlined';
import UnfoldMoreIcon from '@mui/icons-material/UnfoldMore';

import { useApi } from 'hooks/useApi';
import UserAvatar from 'components/UserAvatar';
import khyloIcon from 'assets/img/khylo-icon.png';
import { KhyloProfileMenu } from './KhyloProfileMenu';
import { MY_STUFF, isPlaceActive, usePlaces, type Place } from './places';
import './KhyloNavRail.scss';

const SETTINGS_PATHS = [ '/mypreferences', '/userprofile', '/quickconnect', '/settings' ];

export interface KhyloNavRailProps {
    /** Icons only: folded by the person, or because the window is narrow */
    slim: boolean;
    /** There is room to fold and unfold it */
    canFold: boolean;
    onFold: () => void;
    /** Phones: the sidebar slides in over the page */
    isDrawer: boolean;
    isOpen: boolean;
    onClose: () => void;
}

/** The sidebar, on every page: Home, Khylo TV and Live TV, each library by name, your own lists, then settings and you. */
export const KhyloNavRail: FC<KhyloNavRailProps> = ({ slim, canFold, onFold, isDrawer, isOpen, onClose }) => {
    const location = useLocation();
    const navigate = useNavigate();
    const { user } = useApi();
    const { main, libraries } = usePlaces();
    const isAdmin = Boolean(user?.Policy?.IsAdministrator);

    const [ isMenuOpen, setIsMenuOpen ] = useState(false);
    const footRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!isMenuOpen) return;
        const onDown = (e: MouseEvent) => {
            if (!footRef.current?.contains(e.target as Node)) setIsMenuOpen(false);
        };
        const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setIsMenuOpen(false);
        document.addEventListener('mousedown', onDown);
        document.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('mousedown', onDown);
            document.removeEventListener('keydown', onKey);
        };
    }, [isMenuOpen]);

    const open = (path: string) => {
        onClose();
        navigate(path);
    };

    const row = (place: Place, active = isPlaceActive(place, location)) => (
        <button
            key={place.id}
            type='button'
            onClick={() => open(place.path)}
            className={classNames('khylo-sidebar__row', { 'khylo-sidebar__row--current': active })}
            title={slim ? place.label : undefined}
            aria-label={place.label}
            aria-current={active ? 'page' : undefined}
        >
            <span className='khylo-sidebar__icon'>{place.icon}</span>
            {!slim && <span className='khylo-sidebar__label'>{place.label}</span>}
        </button>
    );

    const section = (title: string, places: Place[]) => places.length > 0 && (
        <div className='khylo-sidebar__section' role='group' aria-label={title}>
            {slim ? <div className='khylo-sidebar__rule' /> : <div className='khylo-sidebar__heading'>{title}</div>}
            {places.map(place => row(place))}
        </div>
    );

    return (
        <>
            {isDrawer && <div className={classNames('khylo-sidebar-scrim', { 'khylo-sidebar-scrim--open': isOpen })} onClick={onClose} aria-hidden='true' />}
            <aside
                className={classNames('khylo-sidebar', {
                    'khylo-sidebar--slim': slim,
                    'khylo-sidebar--drawer': isDrawer,
                    'khylo-sidebar--open': isOpen
                })}
                aria-label='Main navigation'
            >
                <div className='khylo-sidebar__top'>
                    <button type='button' className='khylo-sidebar__brand' onClick={() => open('/home')} aria-label='Khylo home'>
                        <img src={khyloIcon} alt='' />
                        {!slim && <span>Khylo</span>}
                    </button>
                    {canFold && !slim && (
                        <button type='button' className='khylo-sidebar__fold' onClick={onFold} title='Collapse the sidebar (Ctrl+B)' aria-label='Collapse the sidebar'>
                            <MenuOpenIcon />
                        </button>
                    )}
                </div>

                <nav className='khylo-sidebar__list'>
                    {canFold && slim && (
                        <button type='button' className='khylo-sidebar__row' onClick={onFold} title='Show the sidebar (Ctrl+B)' aria-label='Show the sidebar'>
                            <span className='khylo-sidebar__icon'><MenuIcon /></span>
                        </button>
                    )}
                    <div className='khylo-sidebar__section'>{main.map(place => row(place))}</div>
                    {section('Libraries', libraries)}
                    {section('My stuff', MY_STUFF)}
                </nav>

                <div className='khylo-sidebar__foot' ref={footRef}>
                    {isAdmin && row({ id: 'admin', label: 'Server dashboard', path: '/dashboard', icon: <AdminPanelSettingsOutlined /> })}
                    {row(
                        { id: 'settings', label: 'Settings', path: '/mypreferencesmenu', icon: <SettingsOutlined /> },
                        SETTINGS_PATHS.some(path => location.pathname.startsWith(path))
                    )}
                    <button
                        type='button'
                        className='khylo-sidebar__person'
                        onClick={() => setIsMenuOpen(o => !o)}
                        aria-haspopup='menu'
                        aria-expanded={isMenuOpen}
                        aria-label={`${user?.Name ?? 'You'}: switch profile and more`}
                        title={slim ? user?.Name ?? undefined : undefined}
                    >
                        <UserAvatar user={user} size={32} />
                        {!slim && (
                            <>
                                <span className='khylo-sidebar__person-text'>
                                    <strong>{user?.Name}</strong>
                                    <small>Switch profile</small>
                                </span>
                                <UnfoldMoreIcon />
                            </>
                        )}
                    </button>
                    {isMenuOpen && (
                        <div className='khylo-sidebar__menu'>
                            <KhyloProfileMenu
                                onDone={() => {
                                    setIsMenuOpen(false);
                                    onClose();
                                }}
                            />
                        </div>
                    )}
                </div>
            </aside>
        </>
    );
};
