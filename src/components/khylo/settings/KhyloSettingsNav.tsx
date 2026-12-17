// Settings, laid out like the Windows app's: the sections down the left, the chosen one on the right. The shell draws this list
// beside every settings page; on a phone it shows at the top of the first page only.
import React, { type FC, type ReactElement } from 'react';
import { NavLink, useLocation, useSearchParams } from 'react-router-dom';
import classNames from 'classnames';
import AccountCircleOutlinedIcon from '@mui/icons-material/AccountCircleOutlined';
import ClosedCaptionOutlinedIcon from '@mui/icons-material/ClosedCaptionOutlined';
import DevicesOutlinedIcon from '@mui/icons-material/DevicesOutlined';
import HomeOutlinedIcon from '@mui/icons-material/HomeOutlined';
import KeyboardOutlinedIcon from '@mui/icons-material/KeyboardOutlined';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import PlayCircleOutlineIcon from '@mui/icons-material/PlayCircleOutline';
import TuneOutlinedIcon from '@mui/icons-material/TuneOutlined';

import layoutManager from 'components/layoutManager';
import { useHeadOfHousehold } from 'hooks/useHeadOfHousehold';
import { useQuickConnectEnabled } from 'hooks/useQuickConnect';
import globalize from 'lib/globalize';
import browser from 'scripts/browser';
import keyboardNavigation from 'scripts/keyboardNavigation';
import './KhyloSettings.scss';

export const SETTINGS_HOME = '/mypreferencesmenu';

interface Section {
    path: string;
    label: string;
    icon: ReactElement;
    isHidden?: boolean;
}

export const SETTINGS_ROUTES = [
    SETTINGS_HOME,
    '/userprofile',
    '/mypreferencesdisplay',
    '/mypreferenceshome',
    '/mypreferencesplayback',
    '/mypreferencessubtitles',
    '/mypreferencescontrols',
    '/quickconnect'
];

export const KhyloSettingsNav: FC = () => {
    const { pathname } = useLocation();
    const [ params ] = useSearchParams();
    // Kids profiles don't add devices (Docs/SIGN_IN.md)
    const { canAddDevices } = useHeadOfHousehold();
    const { data: isQuickConnectEnabled } = useQuickConnectEnabled();

    // An administrator can open someone else's settings from the dashboard: every section stays on that person
    const userId = params.get('userId');
    const search = userId ? `?userId=${encodeURIComponent(userId)}` : '';

    const sections: Section[] = [
        { path: SETTINGS_HOME, label: 'Account', icon: <AccountCircleOutlinedIcon /> },
        { path: '/userprofile', label: 'Photo and password', icon: <LockOutlinedIcon /> },
        { path: '/mypreferencesplayback', label: globalize.translate('TitlePlayback'), icon: <PlayCircleOutlineIcon /> },
        { path: '/mypreferencessubtitles', label: globalize.translate('Subtitles'), icon: <ClosedCaptionOutlinedIcon /> },
        { path: '/mypreferencesdisplay', label: globalize.translate('Display'), icon: <TuneOutlinedIcon /> },
        { path: '/mypreferenceshome', label: globalize.translate('Home'), icon: <HomeOutlinedIcon /> },
        {
            path: '/mypreferencescontrols',
            label: globalize.translate('Controls'),
            icon: <KeyboardOutlinedIcon />,
            isHidden: browser.mobile || (!keyboardNavigation.canEnableGamepad() && !layoutManager.tv)
        },
        { path: '/quickconnect', label: 'Add a device', icon: <DevicesOutlinedIcon />, isHidden: !canAddDevices || !isQuickConnectEnabled }
    ];

    return (
        <nav className={classNames('khylo-settings-nav', { 'khylo-settings-nav--home': pathname === SETTINGS_HOME })} aria-label='Settings'>
            <h1>{globalize.translate('Settings')}</h1>
            {sections.filter(section => !section.isHidden).map(({ path, label, icon }) => (
                <NavLink key={path} to={path + search} className={({ isActive }) => classNames('khylo-settings-nav__item', { 'khylo-settings-nav__item--on': isActive })}>
                    {icon}
                    <span>{label}</span>
                </NavLink>
            ))}
        </nav>
    );
};
