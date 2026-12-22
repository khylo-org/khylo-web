import { getAuthenticationApi } from '@khylo/sdk/lib/utils/api/authentication-api';
import React, { type FC, type FormEvent, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import Loading from 'components/loading/LoadingComponent';
import { SettingsPage } from 'components/khylo/settings/KhyloSettings';
import { KhyloButton } from 'components/khylo/ui/KhyloButton';
import { useApi } from 'hooks/useApi';
import { useHeadOfHousehold } from 'hooks/useHeadOfHousehold';
import { useUsers } from 'hooks/useUsers';

import { codeApprovalFailure } from 'utils/codeApprovalFailure';

import 'components/khylo/signin/auth.scss';

const CODE_LENGTH = 6;

/** Letters and digits only, in capitals, as the device shows them. */
const cleanCode = (value: string) => value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LENGTH);

/** Approves a code shown on a TV or other device, signing that device in. */
const QuickConnectPage: FC = () => {
    const { api, user } = useApi();
    // Kids profiles don't sign devices in or approve codes (Docs/SIGN_IN.md); the server checks too
    const { canAddDevices } = useHeadOfHousehold();
    const { data: users, isPending } = useUsers();
    const navigate = useNavigate();
    const [ searchParams ] = useSearchParams();
    const isAdmin = Boolean(user?.Policy?.IsAdministrator);
    // Scanning the device's QR code opens this page with its code filled in
    const [ code, setCode ] = useState(() => cleanCode(searchParams.get('code') ?? ''));
    const [ userId, setUserId ] = useState(searchParams.get('userId') ?? user?.Id ?? '');
    const [ status, setStatus ] = useState<'idle' | 'approving' | 'approved' | 'failed'>('idle');
    const [ failure, setFailure ] = useState('');
    // Set when the code was someone's "Forgot password" request rather than a device signing in
    const [ resetFor, setResetFor ] = useState<string | null>(null);

    const approve = (e: FormEvent) => {
        e.preventDefault();
        if (!api || code.length !== CODE_LENGTH) return;

        setStatus('approving');
        setResetFor(null);
        // A password reset code first (one's own, or anyone's for an administrator), then a device's Quick Connect code
        api.axiosInstance.post<{ UserName: string }>(
            `${api.basePath}/Khylo/PasswordReset/Approve`,
            { Code: code },
            { headers: { Authorization: api.authorizationHeader } }
        )
            .then(response => {
                setResetFor(response.data.UserName);
                setStatus('approved');
            })
            .catch(() => getAuthenticationApi(api)
                .authorizeQuickConnect({ code, userId: isAdmin ? userId || undefined : undefined })
                .then(() => setStatus('approved'))
                .catch((error: unknown) => {
                    setFailure(codeApprovalFailure(error));
                    setStatus('failed');
                }));
    };

    const reset = () => {
        setCode('');
        setStatus('idle');
        setResetFor(null);
    };

    if (isPending) return <Loading />;

    if (!canAddDevices) {
        return (
            <SettingsPage
                id='quickConnectPreferencesPage'
                title='Add a device'
                lead='Kids profiles can’t add devices or approve codes. Ask a grown-up to do it from their profile.'
            />
        );
    }

    const signInAs = users?.find(u => u.Id === userId)?.Name ?? user?.Name;

    if (status === 'approved') {
        return (
            <SettingsPage
                id='quickConnectPreferencesPage'
                title={resetFor ? 'Password reset approved' : 'Device added'}
                lead={resetFor ?
                    `The sign-in page can now choose a new password for ${resetFor}.` :
                    `It will sign in as ${signInAs ?? 'you'} in a few seconds.`}
            >
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                    <KhyloButton variant='primary' onClick={() => navigate('/home')}>Done</KhyloButton>
                    <KhyloButton onClick={reset}>Add another device</KhyloButton>
                </div>
            </SettingsPage>
        );
    }

    return (
        <SettingsPage
            id='quickConnectPreferencesPage'
            title='Add a device'
            lead='On the TV or other device, choose “Sign in with a code”. Type the code it shows here, or scan its picture with your phone’s camera.'
            shouldAutoFocus
        >
            <div className='khylo-set khylo-set--tall'>
                <form className='khylo-settings-page__form' onSubmit={approve}>
                    <label className='khylo-field khylo-field--code'>
                        <span>The device’s code</span>
                        <input
                            value={code}
                            onChange={e => {
                                setCode(cleanCode(e.target.value));
                                if (status === 'failed') setStatus('idle');
                            }}
                            placeholder='ABC123'
                            autoComplete='one-time-code'
                            autoCapitalize='characters'
                            spellCheck={false}
                            maxLength={CODE_LENGTH + 2}
                            aria-invalid={status === 'failed'}
                            aria-describedby='khyloDeviceCodeHelp'
                        />
                        <small id='khyloDeviceCodeHelp' role={status === 'failed' ? 'alert' : undefined}>
                            {status === 'failed' ? failure : 'Only approve devices you own: the device signs in to this account.'}
                        </small>
                    </label>

                    {isAdmin && (users?.length ?? 0) > 1 && (
                        <label className='khylo-field'>
                            <span>Sign the device in as</span>
                            <select value={userId} onChange={e => setUserId(e.target.value)}>
                                {users?.filter(u => !u.Policy?.IsDisabled).map(u => (
                                    <option key={u.Id} value={u.Id ?? ''}>{u.Name}</option>
                                ))}
                            </select>
                        </label>
                    )}

                    <KhyloButton type='submit' variant='primary' size='lg' disabled={code.length !== CODE_LENGTH || status === 'approving'}>
                        {status === 'approving' ? 'Adding…' : 'Add device'}
                    </KhyloButton>
                </form>
            </div>
            <p className='khylo-settings-page__lead' style={{ marginTop: 18 }}>
                This also approves a new password: type the code a sign-in page shows after “Forgot password”.
            </p>
        </SettingsPage>
    );
};

export default QuickConnectPage;
