import React, { type FC, type ReactElement } from 'react';
import { useNavigate } from 'react-router-dom';
import PersonOutlineIcon from '@mui/icons-material/PersonOutline';
import SettingsOutlinedIcon from '@mui/icons-material/SettingsOutlined';
import TuneOutlinedIcon from '@mui/icons-material/TuneOutlined';
import DevicesOutlinedIcon from '@mui/icons-material/DevicesOutlined';
import AdminPanelSettingsOutlined from '@mui/icons-material/AdminPanelSettingsOutlined';
import EditOutlined from '@mui/icons-material/EditOutlined';
import LogoutOutlinedIcon from '@mui/icons-material/LogoutOutlined';
import SwitchAccountOutlinedIcon from '@mui/icons-material/SwitchAccountOutlined';
import QrCode2Outlined from '@mui/icons-material/QrCode2Outlined';

import { useApi } from 'hooks/useApi';
import { useHeadOfHousehold } from 'hooks/useHeadOfHousehold';
import { logout } from 'utils/dashboard';
import { openShellDialog } from './shellDialogs';
import './KhyloProfileMenu.scss';

interface Entry {
    id: string;
    label: string;
    icon: ReactElement;
    run: () => void;
    danger?: boolean;
}

/**
 * What the signed-in person can do with their account. Kids profiles don't approve codes or sign other devices in, and only
 * the head of the household signs out (Docs/SIGN_IN.md).
 */
export const KhyloProfileMenu: FC<{ onDone: () => void }> = ({ onDone }) => {
    const { user } = useApi();
    const { isHead, canAddDevices } = useHeadOfHousehold();
    const navigate = useNavigate();
    const isAdmin = Boolean(user?.Policy?.IsAdministrator);
    const go = (path: string) => () => navigate(path);

    const groups: Entry[][] = [
        [
            { id: 'switch', label: 'Switch profile', icon: <SwitchAccountOutlinedIcon />, run: () => openShellDialog('profiles') },
            { id: 'profile', label: 'Profile', icon: <PersonOutlineIcon />, run: go('/userprofile') },
            { id: 'settings', label: 'Settings', icon: <SettingsOutlinedIcon />, run: go('/mypreferencesmenu') },
            { id: 'display', label: 'Display & audio', icon: <TuneOutlinedIcon />, run: go('/mypreferencesdisplay') }
        ],
        canAddDevices ? [
            { id: 'add', label: 'Add a device', icon: <DevicesOutlinedIcon />, run: go('/quickconnect') },
            { id: 'another', label: 'Sign in another device', icon: <QrCode2Outlined />, run: () => openShellDialog('another-device') }
        ] : [],
        isAdmin ? [
            { id: 'dashboard', label: 'Server dashboard', icon: <AdminPanelSettingsOutlined />, run: go('/dashboard') },
            { id: 'metadata', label: 'Metadata manager', icon: <EditOutlined />, run: go('/dashboard/metadata') }
        ] : [],
        isHead ? [
            { id: 'signout', label: 'Sign out', icon: <LogoutOutlinedIcon />, run: () => logout(), danger: true }
        ] : []
    ];

    return (
        <div className='khylo-profile-menu' role='menu' aria-label='Your account'>
            {groups.filter(group => group.length > 0).map(group => (
                <div key={group[0].id} className='khylo-profile-menu__group'>
                    {group.map(entry => (
                        <button
                            key={entry.id}
                            type='button'
                            role='menuitem'
                            className={`khylo-profile-menu__item${entry.danger ? ' khylo-profile-menu__item--danger' : ''}`}
                            onClick={() => {
                                onDone();
                                entry.run();
                            }}
                        >
                            {entry.icon}
                            <span>{entry.label}</span>
                        </button>
                    ))}
                </div>
            ))}
        </div>
    );
};
