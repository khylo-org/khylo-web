import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { KhyloAuthPage, KhyloField } from 'components/khylo/signin/KhyloAuthPage';
import { KhyloButton } from 'components/khylo/ui/KhyloButton';
import { ServerConnections } from 'lib/khylo-apiclient';
import Dashboard from 'utils/dashboard';

interface InviteDetails {
    Code: string;
    ExpiresAtUtc: string;
    IsValid: boolean;
    ServerName: string;
}

const serverBase = () => (ServerConnections.currentApiClient()?.serverAddress() || window.location.origin).replace(/\/$/, '');

/** Where someone lands from an invitation link: they pick a name and password, and are signed straight in. */
export const InvitePage = () => {
    const [params] = useSearchParams();
    const code = params.get('code') || params.get('invite') || '';

    const [details, setDetails] = useState<InviteDetails | null>(null);
    const [status, setStatus] = useState<'loading' | 'ready' | 'invalid'>('loading');
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [confirm, setConfirm] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        if (!code) {
            setStatus('invalid');
            return;
        }
        fetch(`${serverBase()}/Invitations/${encodeURIComponent(code)}/Details`)
            .then(r => (r.ok ? r.json() as Promise<InviteDetails> : Promise.reject(new Error(String(r.status)))))
            .then(d => {
                setDetails(d);
                setStatus(d.IsValid ? 'ready' : 'invalid');
            })
            .catch(() => setStatus('invalid'));
    }, [code]);

    const onSubmit = useCallback(async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        const name = username.trim();
        if (!name) {
            setError('Choose a name to sign in with.');
            return;
        }
        if (password.length < 8) {
            setError('Use a password with at least 8 characters.');
            return;
        }
        if (password !== confirm) {
            setError('The passwords don’t match.');
            return;
        }

        setBusy(true);
        try {
            const response = await fetch(`${serverBase()}/Invitations/${encodeURIComponent(code)}/Redeem`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ Username: name, Password: password })
            });
            if (!response.ok) {
                const body = await response.json().catch(() => ({})) as { Message?: string };
                throw new Error(body.Message || 'That didn’t work. Try a different name.');
            }

            // Account made; sign straight in
            const apiClient = ServerConnections.currentApiClient();
            if (!apiClient) {
                void Dashboard.navigate('login');
                return;
            }
            const result = await apiClient.authenticateUserByName(name, password);
            Dashboard.onServerChanged(result.User?.Id, result.AccessToken, apiClient);
            void Dashboard.navigate('home');
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Something went wrong.');
            setBusy(false);
        }
    }, [code, username, password, confirm]);

    const serverName = details?.ServerName || 'Khylo';

    if (status === 'loading') {
        return (
            <KhyloAuthPage id='khyloInvitePage' title='You’re invited'>
                <p className='khylo-auth__waiting'><span className='khylo-spinner' aria-hidden='true' />Opening your invitation…</p>
            </KhyloAuthPage>
        );
    }

    if (status === 'invalid') {
        return (
            <KhyloAuthPage id='khyloInvitePage' title='This invitation can’t be used' lead='It may have expired or already been used. Ask whoever sent it for a new one.'>
                <KhyloButton size='lg' fullWidth onClick={() => { void Dashboard.navigate('login'); }}>Go to sign in</KhyloButton>
            </KhyloAuthPage>
        );
    }

    return (
        <KhyloAuthPage id='khyloInvitePage' title={`Join ${serverName}`} lead='You’re invited. Pick a name and password: you’ll use them to sign in on every device.'>
            <form onSubmit={onSubmit}>
                <KhyloField label='Name' value={username} onChange={e => setUsername(e.target.value)} autoComplete='username' autoCapitalize='off' />
                <KhyloField label='Password' type='password' help='At least 8 characters.' value={password} onChange={e => setPassword(e.target.value)} autoComplete='new-password' />
                <KhyloField label='Password again' type='password' value={confirm} onChange={e => setConfirm(e.target.value)} autoComplete='new-password' />
                <p className='khylo-auth__error' role='alert'>{error}</p>
                <KhyloButton type='submit' variant='primary' size='lg' className='khylo-auth__submit' fullWidth disabled={busy}>
                    {busy ? 'Creating your account…' : 'Create account'}
                </KhyloButton>
            </form>
        </KhyloAuthPage>
    );
};

export default InvitePage;
