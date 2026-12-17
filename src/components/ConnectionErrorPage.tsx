import DOMPurify from 'dompurify';
import React, { FC, useCallback, useEffect, useState } from 'react';

import { appHost } from 'components/apphost';
import { KhyloAuthPage } from 'components/khylo/signin/KhyloAuthPage';
import { KhyloButton } from 'components/khylo/ui/KhyloButton';
import toast from 'components/toast/toast';
import { AppFeature } from 'constants/appFeature';
import globalize from 'lib/globalize';
import { ConnectionState, ServerConnections } from 'lib/khylo-apiclient';

interface ConnectionErrorPageProps {
    state: ConnectionState
}

const ConnectionErrorPage: FC<ConnectionErrorPageProps> = ({
    state
}) => {
    const [ title, setTitle ] = useState<string>();
    const [ htmlMessage, setHtmlMessage ] = useState<string>();
    const [ message, setMessage ] = useState<string>();
    const [ isConnectDisabled, setIsConnectDisabled ] = useState(false);

    const onForceConnect = useCallback(async () => {
        setIsConnectDisabled(true);

        try {
            const server = ServerConnections.getLastUsedServer();
            await ServerConnections.updateSavedServerId(server);
            window.location.reload();
        } catch (err) {
            console.error('[ConnectionErrorPage] Failed to force connect to server', err);
            toast(globalize.translate('HeaderConnectionFailure'));
            setIsConnectDisabled(false);
        }
    }, []);

    useEffect(() => {
        switch (state) {
            case ConnectionState.ServerMismatch:
                setTitle(globalize.translate('HeaderServerMismatch'));
                setHtmlMessage(undefined);
                setMessage(globalize.translate('MessageServerMismatch'));
                return;
            case ConnectionState.ServerUpdateNeeded:
                setTitle(globalize.translate('HeaderUpdateRequired'));
                setHtmlMessage(globalize.translate(
                    'ServerUpdateNeeded',
                    '<a href="https://github.com/khylo-org/khylo/releases">github.com/khylo-org/khylo/releases</a>'
                ));
                setMessage(undefined);
                return;
            case ConnectionState.Unavailable:
                setTitle(globalize.translate('HeaderServerUnavailable'));
                setHtmlMessage(undefined);
                setMessage(globalize.translate('MessageUnableToConnectToServer'));
        }
    }, [ state ]);

    if (!title) return;

    return (
        <KhyloAuthPage id='connectionErrorPage' title={title} lead={message} shouldAutoFocus>
            {htmlMessage && <p className='khylo-auth__text' dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(htmlMessage) }} />}
            <KhyloButton variant='primary' size='lg' fullWidth onClick={() => window.location.reload()}>Try again</KhyloButton>
            <div className='khylo-auth__links'>
                {appHost.supports(AppFeature.MultiServer) && (
                    <button type='button' className='khylo-auth__link' onClick={() => { window.location.hash = '#/selectserver'; }}>
                        {globalize.translate('ButtonChangeServer')}
                    </button>
                )}
                {state === ConnectionState.ServerMismatch && (
                    <button type='button' className='khylo-auth__link' onClick={() => { void onForceConnect(); }} disabled={isConnectDisabled}>
                        {globalize.translate('ConnectAnyway')}
                    </button>
                )}
            </div>
        </KhyloAuthPage>
    );
};

export default ConnectionErrorPage;
