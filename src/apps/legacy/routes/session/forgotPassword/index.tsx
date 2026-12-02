import { ForgotPasswordAction } from '@khylo/sdk/lib/generated-client/models/forgot-password-action';
import React, { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import alert from 'components/alert';
import Page from 'components/Page';
import Button from 'elements/khylo-button/Button';
import Input from 'elements/khylo-input/Input';
import globalize from 'lib/globalize';
import ServerConnections from 'lib/khylo-apiclient/ServerConnections';
import Dashboard from 'utils/dashboard';
import { getAuthenticationApi } from 'utils/sdk/authentication-api';
import { isValidUrl } from 'utils/url';
import shell from 'scripts/shell';

/** What the server answers when a reset is asked for (Docs/SIGN_IN.md, Forgot password). */
interface ResetStart {
    Code: string;
    Secret: string;
    ExpiresInSeconds: number;
}

type Step =
    | { kind: 'name' }
    | { kind: 'waiting'; code: string; secret: string; expiresAt: number }
    | { kind: 'approved'; secret: string }
    | { kind: 'expired' };

const POLL_MS = 3000;

// Where to read the PIN, for each kind of install. The data folder is open only to administrators (on Linux to root), so
// each way asks for one; the commands expand the * as that account, which may list the folder
const CODE = '<code style="word-break:break-all;">';
const SERVER_PIN_HELP = '<div style="text-align:left;line-height:1.6;">'
    + '<p>Khylo made a one-time PIN on the server. It lasts 30 minutes. To see it, at the server:</p>'
    + '<p><b>Windows:</b> open the Start menu, then Khylo, then <b>Show password reset PIN</b>, and choose Yes when Windows asks.</p>'
    + `<p><b>Linux:</b> run ${CODE}sudo sh -c 'cat /var/lib/khylo/passwordreset*.json'</code></p>`
    + `<p><b>Proxmox:</b> on the host, run ${CODE}pct exec &lt;container id&gt; -- sh -c 'cat /var/lib/khylo/passwordreset*.json'</code></p>`
    + `<p><b>Docker:</b> run ${CODE}docker exec khylo sh -c 'cat /config/passwordreset*.json'</code></p>`
    + `<p><b>Mac:</b> in Finder choose Go, then Go to Folder, type ${CODE}~/Library/Application Support/Khylo/data</code> and open the passwordreset file.</p>`
    + '<p>Type the PIN on the next page, then choose a new password.</p>'
    + '</div>';

// The SDK has no calls for these yet, so they go through its HTTP client with the app's Authorization header
const request = async <T, >(method: 'get' | 'post', path: string, body?: unknown): Promise<T> => {
    const api = ServerConnections.getApi();
    if (!api) throw new Error('The server isn\'t connected.');
    const response = await api.axiosInstance.request<T>({
        method,
        url: `${api.basePath}${path}`,
        data: body,
        headers: { Authorization: api.authorizationHeader }
    });
    return response.data;
};

const errorText = (err: unknown, fallback: string) => {
    const data = (err as { response?: { data?: unknown } }).response?.data;
    return typeof data === 'string' && data ? data : fallback;
};

const minutesAndSeconds = (seconds: number) => {
    const s = Math.max(0, Math.round(seconds));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/**
 * Forgot password: ask for a reset and get a code; the person approves it on a device still signed in as them, or tells an
 * administrator who approves it in the dashboard; then choose a new password here and be signed in. The file PIN on the server
 * is the last resort, for when nobody can approve.
 */
export const ForgotPasswordPage = () => {
    const navigate = useNavigate();
    const [ username, setUsername ] = useState('');
    const [ step, setStep ] = useState<Step>({ kind: 'name' });
    const [ busy, setBusy ] = useState(false);
    const [ error, setError ] = useState<string | null>(null);
    const [ password, setPassword ] = useState('');
    const [ confirm, setConfirm ] = useState('');
    const [ now, setNow ] = useState(() => Date.now());

    // While waiting: ask the server every few seconds, and count the code down. Stops when the page is left or the step changes.
    useEffect(() => {
        if (step.kind !== 'waiting') return;
        let stopped = false;
        const tick = window.setInterval(() => setNow(Date.now()), 1000);
        const poll = window.setInterval(() => {
            request<{ Stage: string }>('get', `/Khylo/PasswordReset/${step.secret}`)
                .then(status => {
                    if (stopped) return;
                    if (status.Stage === 'Approved') setStep({ kind: 'approved', secret: step.secret });
                    else if (status.Stage === 'Gone') setStep({ kind: 'expired' });
                })
                .catch(() => undefined);
        }, POLL_MS);
        return () => {
            stopped = true;
            window.clearInterval(tick);
            window.clearInterval(poll);
        };
    }, [ step ]);

    const askForCode = useCallback(async (e?: FormEvent) => {
        e?.preventDefault();
        const name = username.trim();
        if (!name || busy) return;
        setBusy(true);
        setError(null);
        try {
            const start = await request<ResetStart>('post', '/Khylo/PasswordReset', { UserName: name });
            setStep({ kind: 'waiting', code: start.Code, secret: start.Secret, expiresAt: Date.now() + start.ExpiresInSeconds * 1000 });
        } catch (err) {
            setError(errorText(err, 'Couldn\'t ask the server for a reset. Try again.'));
        } finally {
            setBusy(false);
        }
    }, [ username, busy ]);

    const choosePassword = useCallback(async (e: FormEvent) => {
        e.preventDefault();
        if (step.kind !== 'approved' || busy) return;
        if (password !== confirm) {
            setError('The two passwords aren\'t the same.');
            return;
        }
        setBusy(true);
        setError(null);
        try {
            const done = await request<{ UserName: string }>('post', `/Khylo/PasswordReset/${step.secret}/Complete`, { NewPassword: password });

            // Signed straight in with the new password, the way the sign-in page does it
            const apiClient = ServerConnections.currentApiClient();
            if (!apiClient) {
                navigate('/login');
                return;
            }
            const result = await apiClient.authenticateUserByName(done.UserName, password);
            if (!result.User?.Id || !result.AccessToken) {
                navigate('/login');
                return;
            }
            Dashboard.onServerChanged(result.User.Id, result.AccessToken, apiClient);
            void Dashboard.navigate(result.User.Policy?.IsAdministrator ? 'dashboard' : 'home');
        } catch (err) {
            setError(errorText(err, 'Couldn\'t set the new password. Try again.'));
        } finally {
            setBusy(false);
        }
    }, [ step, busy, password, confirm, navigate ]);

    // The last resort: a one-time PIN written into Khylo's data folder on the server itself, from the home network only
    const resetOnServer = useCallback(async () => {
        const api = ServerConnections.getApi();
        if (!api) return;
        const name = username.trim();
        if (!name) {
            setError('Type your user name first.');
            return;
        }
        try {
            const result = (await getAuthenticationApi(api).forgotPassword({ forgotPasswordDto: { EnteredUsername: name } })).data;
            if (result.Action === ForgotPasswordAction.PinCode && result.PinFile && isValidUrl(result.PinFile)) {
                shell.openUrl(result.PinFile);
                await alert({ text: globalize.translate('MessageForgotPasswordRedirect'), title: globalize.translate('ButtonForgotPassword') });
                navigate('/login');
            } else if (result.Action === ForgotPasswordAction.PinCode) {
                await alert({
                    title: 'Reset it on the server',
                    text: SERVER_PIN_HELP
                });
                navigate('/forgotpasswordpin');
            } else {
                await alert({ title: globalize.translate('ButtonForgotPassword'), text: globalize.translate('MessageForgotPasswordInNetworkRequired') });
            }
        } catch {
            setError('Couldn\'t reach the server. Try again.');
        }
    }, [ username, navigate ]);

    const serverOption = (
        <p className='fieldDescription' style={{ marginTop: '1.5em' }}>
            Nobody can approve it?{' '}
            <button
                type='button'
                onClick={() => { void resetOnServer(); }}
                style={{ background: 'none', border: 'none', padding: 0, color: 'inherit', textDecoration: 'underline', cursor: 'pointer', font: 'inherit' }}
            >
                Reset it on the server itself
            </button>
            {' '}(from your home network, with access to the server&apos;s files).
        </p>
    );

    return (
        <Page id='forgotPasswordPage' className='standalonePage forgotPasswordPage mainAnimatedPage' shouldAutoFocus>
            <div className='padded-left padded-right padded-bottom-page'>
                <div style={{ textAlign: 'left', maxWidth: '34em', margin: '0 auto' }}>
                    <h1>{globalize.translate('ButtonForgotPassword')}</h1>

                    {step.kind === 'name' && (
                        <form onSubmit={e => { void askForCode(e); }}>
                            <div className='inputContainer'>
                                <Input
                                    type='text'
                                    id='txtName'
                                    label={globalize.translate('LabelUser')}
                                    autoComplete='username'
                                    value={username}
                                    onChange={e => setUsername(e.target.value)}
                                />
                                <div className='fieldDescription'>
                                    You&apos;ll get a code. Approve it on a device that&apos;s still signed in as you, or ask someone who manages
                                    this server to approve it. Then you choose a new password here.
                                </div>
                            </div>
                            {error && <p className='fieldDescription' style={{ color: '#ef8f8f' }}>{error}</p>}
                            <Button type='submit' id='btnSubmit' className='raised submit block' title={busy ? 'Asking…' : 'Get a code'} />
                            <Button type='button' id='btnCancel' className='raised cancel block btnCancel' title={globalize.translate('ButtonCancel')} onClick={() => navigate(-1)} />
                            {serverOption}
                        </form>
                    )}

                    {step.kind === 'waiting' && (
                        <div>
                            <p>Your code:</p>
                            <p style={{ fontSize: '2.4em', fontWeight: 700, letterSpacing: '0.25em', margin: '0.2em 0 0.4em' }} aria-live='polite'>{step.code}</p>
                            <p className='fieldDescription'>
                                {`Expires in ${minutesAndSeconds((step.expiresAt - now) / 1000)}. `}
                                Give this code only to the person helping you.
                            </p>
                            <p>Approve it on a device that&apos;s still signed in as {username.trim()}:</p>
                            <ul>
                                <li>on your TV: <b>Settings</b>, <b>Approve a code</b></li>
                                <li>on an iPhone or iPad: <b>Account</b>, <b>Add a Device</b></li>
                                <li>in a web browser: <b>Settings</b>, <b>Add a device</b> (Quick Connect)</li>
                            </ul>
                            <p>Or read the code to someone who manages this server. They approve it in the dashboard under <b>Users</b>.</p>
                            <p className='fieldDescription'>Waiting for approval…</p>
                            <Button type='button' className='raised cancel block' title='Start again' onClick={() => setStep({ kind: 'name' })} />
                            {serverOption}
                        </div>
                    )}

                    {step.kind === 'approved' && (
                        <form onSubmit={e => { void choosePassword(e); }}>
                            <p>Approved. Choose a new password for {username.trim()}.</p>
                            <div className='inputContainer'>
                                <Input type='password' id='txtNewPassword' label='New password' autoComplete='new-password' value={password} onChange={e => setPassword(e.target.value)} />
                            </div>
                            <div className='inputContainer'>
                                <Input type='password' id='txtNewPasswordConfirm' label='New password again' autoComplete='new-password' value={confirm} onChange={e => setConfirm(e.target.value)} />
                            </div>
                            {error && <p className='fieldDescription' style={{ color: '#ef8f8f' }}>{error}</p>}
                            <Button type='submit' className='raised submit block' title={busy ? 'Saving…' : 'Save and sign in'} />
                        </form>
                    )}

                    {step.kind === 'expired' && (
                        <div>
                            <p>That code ran out before it was approved, or it was turned down.</p>
                            <Button type='button' className='raised submit block' title='Start again' onClick={() => setStep({ kind: 'name' })} />
                            {serverOption}
                        </div>
                    )}
                </div>
            </div>
        </Page>
    );
};

export default ForgotPasswordPage;
