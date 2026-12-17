import React, { useMemo, type FC } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { appHost } from 'components/apphost';
import { profileColor } from 'components/khylo/profiles/profileColor';
import { SettingsCard, SettingsPage } from 'components/khylo/settings/KhyloSettings';
import { openShellDialog } from 'components/khylo/shell/shellDialogs';
import { KhyloButton } from 'components/khylo/ui/KhyloButton';
import layoutManager from 'components/layoutManager';
import Loading from 'components/loading/LoadingComponent';
import { AppFeature } from 'constants/appFeature';
import { useApi } from 'hooks/useApi';
import { useHeadOfHousehold } from 'hooks/useHeadOfHousehold';
import { useUsers } from 'hooks/useUsers';
import globalize from 'lib/globalize';
import { ServerConnections } from 'lib/khylo-apiclient';
import Dashboard from 'utils/dashboard';
import shell from 'scripts/shell';

/** Settings opens on your account: who is signed in, to which server, and what you can do with this device. */
const UserSettingsPage: FC = () => {
    const navigate = useNavigate();
    const { user: currentUser } = useApi();
    // Kids profiles don't add devices; only the head of the household signs out and changes server (Docs/SIGN_IN.md)
    const { isHead, canAddDevices } = useHeadOfHousehold();
    const [ searchParams ] = useSearchParams();
    const { data: users } = useUsers();

    const userId = searchParams.get('userId') || currentUser?.Id;
    const isOwn = Boolean(userId && userId === currentUser?.Id);
    const user = isOwn ? currentUser : users?.find(({ Id }) => userId === Id);

    const photo = useMemo(() => {
        if (!user?.Id || !user.PrimaryImageTag) return null;
        return window.ApiClient.getUserImageUrl(user.Id, { tag: user.PrimaryImageTag, type: 'Primary' });
    }, [ user?.Id, user?.PrimaryImageTag ]);

    if (!userId || !user) return <Loading />;

    const server = ServerConnections.currentApiClient();
    const serverName = (server as unknown as { serverInfo?: () => { Name?: string } | undefined })?.serverInfo?.()?.Name || 'your Khylo server';
    const isAdmin = Boolean(user.Policy?.IsAdministrator);
    const openProfile = () => navigate(`/userprofile?userId=${userId}`);

    return (
        <SettingsPage id='userSettingsHubPage' title='Account' isHome>
            <SettingsCard
                lead={
                    <span
                        className='khylo-set__face'
                        style={photo ? { backgroundImage: `url("${photo}")` } : { backgroundColor: profileColor(userId) }}
                        aria-hidden='true'
                    >
                        {!photo && (user.Name ?? '').charAt(0).toUpperCase()}
                    </span>
                }
                title={user.Name}
                detail={`${isOwn ? `Signed in to ${serverName}` : `On ${serverName}`}${isAdmin ? '  ·  Administrator' : ''}`}
            >
                <KhyloButton onClick={openProfile}>Photo and password</KhyloButton>
                {isOwn && <KhyloButton onClick={() => openShellDialog('profiles')}>Switch profile</KhyloButton>}
            </SettingsCard>

            {isOwn && (
                <>
                    <SettingsCard title='Server' detail={server?.serverAddress()}>
                        {isHead && appHost.supports(AppFeature.MultiServer) && <KhyloButton onClick={() => Dashboard.selectServer()}>Change server</KhyloButton>}
                    </SettingsCard>
                    {canAddDevices && (
                        <SettingsCard title='Sign in another device' detail='Shows a code to scan with the Khylo app on a phone or tablet. It signs in as you, with nothing to type.'>
                            <KhyloButton onClick={() => openShellDialog('another-device')}>Show the code</KhyloButton>
                        </SettingsCard>
                    )}
                    {appHost.supports(AppFeature.ClientSettings) && (
                        <SettingsCard title={globalize.translate('ClientSettings')} detail='Settings for this device only.'>
                            <KhyloButton onClick={() => shell.openClientSettings()}>Open</KhyloButton>
                        </SettingsCard>
                    )}
                    {appHost.supports(AppFeature.DownloadManagement) && (
                        <SettingsCard title={globalize.translate('DownloadManager')} detail='What this device has downloaded to watch offline.'>
                            <KhyloButton onClick={() => shell.openDownloadManager()}>Open</KhyloButton>
                        </SettingsCard>
                    )}
                    {isAdmin && !layoutManager.tv && (
                        <>
                            <h2 className='khylo-settings-page__heading'>Your server</h2>
                            <SettingsCard title='Server dashboard' detail='Libraries, users, playback and how the server is doing.'>
                                <KhyloButton onClick={() => navigate('/dashboard')}>Open</KhyloButton>
                            </SettingsCard>
                            <SettingsCard title={globalize.translate('MetadataManager')} detail='Fix titles, descriptions and pictures.'>
                                <KhyloButton onClick={() => navigate('/dashboard/metadata')}>Open</KhyloButton>
                            </SettingsCard>
                        </>
                    )}
                    {(isHead || appHost.supports(AppFeature.ExitMenu)) && <h2 className='khylo-settings-page__heading'>This device</h2>}
                    {isHead && (
                        <SettingsCard title={globalize.translate('ButtonSignOut')} detail='Signs this device out of your account. Your other devices stay signed in.'>
                            <KhyloButton onClick={() => Dashboard.logout()}>{globalize.translate('ButtonSignOut')}</KhyloButton>
                        </SettingsCard>
                    )}
                    {appHost.supports(AppFeature.ExitMenu) && (
                        <SettingsCard title={globalize.translate('ButtonExitApp')}>
                            <KhyloButton onClick={() => appHost.exit()}>{globalize.translate('ButtonExitApp')}</KhyloButton>
                        </SettingsCard>
                    )}
                </>
            )}
        </SettingsPage>
    );
};

export default UserSettingsPage;
