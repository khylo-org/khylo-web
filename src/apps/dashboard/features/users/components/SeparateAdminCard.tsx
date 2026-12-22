import React, { FC, useState, type FormEvent } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogTitle from '@mui/material/DialogTitle';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';

import { useApi } from 'hooks/useApi';
import Dashboard from 'utils/dashboard';

import { KHYLO_COLORS } from '../../../components/ui';

/**
 * For a server where the administrator also watches: makes a new account that only manages the server and
 * turns the signed-in one into an ordinary account. Shown only to such an administrator.
 */
const SeparateAdminCard: FC = () => {
    const { api, user } = useApi();
    const [ open, setOpen ] = useState(false);
    const [ name, setName ] = useState('');
    const [ password, setPassword ] = useState('');
    const [ confirm, setConfirm ] = useState('');
    const [ currentPassword, setCurrentPassword ] = useState('');
    const [ busy, setBusy ] = useState(false);
    const [ error, setError ] = useState<string | null>(null);
    const [ madeName, setMadeName ] = useState<string | null>(null);

    // An account that only manages the server already has playback switched off
    if (!madeName && (!user?.Policy?.IsAdministrator || user.Policy.EnableMediaPlayback === false)) return null;

    const close = () => {
        setOpen(false);
        setPassword('');
        setConfirm('');
        setCurrentPassword('');
        setError(null);
    };

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        if (!api) return;
        setBusy(true);
        setError(null);
        try {
            const response = await api.axiosInstance.post<{ Name: string }>(
                `${api.basePath}/Khylo/HomeProfiles/Admin/SeparateAdmin`,
                { Name: name.trim(), Password: password, CurrentPassword: currentPassword },
                { headers: { Authorization: api.authorizationHeader } }
            );
            setMadeName(response.data.Name);
        } catch (err) {
            const message = (err as { response?: { data?: unknown } }).response?.data;
            setError(typeof message === 'string' ? message : 'Couldn\'t make the new admin account.');
        } finally {
            setBusy(false);
        }
    };

    const ready = name.trim() && password.length >= 8 && password === confirm && currentPassword;

    return (
        <Box sx={{ mb: 2, p: 2, border: `1px solid ${KHYLO_COLORS.borderSubtle}`, borderRadius: 2, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 2 }}>
            <Box sx={{ flex: 1, minWidth: 260 }}>
                <Typography variant='body2' sx={{ fontWeight: 700, color: KHYLO_COLORS.textPrimary }}>Keep your admin account separate</Typography>
                <Typography variant='body2' sx={{ color: KHYLO_COLORS.textSecondary }}>
                    Make an account that only manages the server, and watch with an ordinary one, so no TV or phone is signed in as an admin.
                </Typography>
            </Box>
            <Button variant='outlined' size='small' onClick={() => setOpen(true)}>Separate my admin account</Button>

            <Dialog open={open} onClose={madeName ? undefined : close} fullWidth maxWidth='xs'>
                <DialogTitle>{madeName ? 'Done' : 'Separate my admin account'}</DialogTitle>
                {madeName ? (
                    <>
                        <DialogContent>
                            <DialogContentText>
                                {`${madeName} now manages the server. ${user?.Name ?? 'Your account'} is an ordinary account: its history, profiles and signed-in TVs are as they were. Sign out, then sign in as ${madeName} when you need the dashboard.`}
                            </DialogContentText>
                        </DialogContent>
                        <DialogActions>
                            <Button variant='contained' onClick={() => Dashboard.logout()}>Sign out</Button>
                        </DialogActions>
                    </>
                ) : (
                    <form onSubmit={e => { void submit(e); }}>
                        <DialogContent>
                            <DialogContentText sx={{ mb: 2 }}>
                                {`${user?.Name ?? 'Your account'} keeps its history, profiles and signed-in TVs, and stops being an admin. It can still record Live TV, but no longer delete movies or shows. The new admin account isn’t for watching: playback is switched off for it.`}
                            </DialogContentText>
                            <Stack spacing={1.5}>
                                <TextField size='small' label='New admin name' value={name} onChange={e => setName(e.target.value)} autoComplete='off' />
                                <TextField size='small' type='password' label='New admin password' helperText='At least 8 characters. Keep it somewhere safe.' value={password} onChange={e => setPassword(e.target.value)} autoComplete='new-password' />
                                <TextField size='small' type='password' label='New admin password again' value={confirm} error={Boolean(confirm) && confirm !== password} onChange={e => setConfirm(e.target.value)} autoComplete='new-password' />
                                <TextField size='small' type='password' label='Your current password' value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} autoComplete='current-password' />
                                {error && <Alert severity='error'>{error}</Alert>}
                            </Stack>
                        </DialogContent>
                        <DialogActions>
                            <Button color='inherit' onClick={close}>Cancel</Button>
                            <Button type='submit' variant='contained' disabled={!ready || busy}>Separate</Button>
                        </DialogActions>
                    </form>
                )}
            </Dialog>
        </Box>
    );
};

export default SeparateAdminCard;
