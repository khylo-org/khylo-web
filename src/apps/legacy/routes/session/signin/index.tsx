import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { KhyloAuthPage } from 'components/khylo/signin/KhyloAuthPage';
import { KhyloButton } from 'components/khylo/ui/KhyloButton';
import { ServerConnections } from 'lib/khylo-apiclient';
import Dashboard from 'utils/dashboard';

interface RedeemResult {
    User?: { Id?: string };
    AccessToken?: string;
}

/**
 * Where a sign-in QR code leads when it's scanned with a phone's own camera instead of the Khylo app:
 * the code signs this browser in as the person who made it.
 */
export const SignInWithCodePage = () => {
    const [ params ] = useSearchParams();
    const code = params.get('code') || '';
    const [ message, setMessage ] = useState<string | null>(null);
    const started = useRef(false);

    useEffect(() => {
        if (started.current) return;
        started.current = true;

        const apiClient = ServerConnections.currentApiClient();
        if (!code || !apiClient) {
            setMessage('That code has run out. Make a new one on the other device.');
            return;
        }

        apiClient.ajax({
            type: 'POST',
            url: apiClient.getUrl('Khylo/SignInCodes/Redeem'),
            data: JSON.stringify({ Code: code }),
            contentType: 'application/json',
            dataType: 'json'
        }).then((result: RedeemResult) => {
            if (!result.User?.Id || !result.AccessToken) throw new Error('No sign-in');
            Dashboard.onServerChanged(result.User.Id, result.AccessToken, apiClient);
            void Dashboard.navigate('home');
        }).catch((err: { status?: number }) => {
            if (err?.status === 403) {
                setMessage('This account can’t sign in right now.');
            } else if (err?.status === 429) {
                setMessage('Too many tries. Wait a minute, then scan a new code.');
            } else {
                setMessage('That code has run out. Make a new one on the other device.');
            }
        });
    }, [ code ]);

    return (
        <KhyloAuthPage id='khyloSignInWithCodePage' title={message ? 'Couldn’t sign in' : 'Signing you in'} lead={message}>
            {message ?
                <KhyloButton size='lg' fullWidth onClick={() => { void Dashboard.navigate('login'); }}>Go to sign in</KhyloButton> :
                <p className='khylo-auth__waiting'><span className='khylo-spinner' aria-hidden='true' />One moment…</p>}
        </KhyloAuthPage>
    );
};

export default SignInWithCodePage;
