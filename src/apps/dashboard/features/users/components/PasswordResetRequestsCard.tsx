import React, { FC, useCallback, useEffect, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';

import { useApi } from 'hooks/useApi';

import { KHYLO_COLORS } from '../../../components/ui';

/** A "Forgot password" item waiting for approval, as administrators see it: never with its code. */
interface Waiting {
    Id: string;
    UserName: string;
    RequestedAt: string;
    FromDevice: string;
    FromAddress: string;
}

const POLL_MS = 15000;

const ago = (iso: string) => {
    const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
    return minutes < 1 ? 'just now' : `${minutes} min ago`;
};

/**
 * Someone who forgot their password asked for a reset on the sign-in page and got a code. An administrator approves it here by
 * typing the code the person reads out (Docs/SIGN_IN.md, Forgot password). Only shown while a item is waiting.
 */
const PasswordResetRequestsCard: FC = () => {
    const { api } = useApi();
    const [ waiting, setWaiting ] = useState<Waiting[]>([]);
    const [ codes, setCodes ] = useState<Record<string, string>>({});
    const [ message, setMessage ] = useState<{ severity: 'success' | 'error'; text: string } | null>(null);
    const [ busy, setBusy ] = useState<string | null>(null);

    const load = useCallback(() => {
        if (!api) return;
        api.axiosInstance.get<Waiting[]>(`${api.basePath}/Khylo/PasswordReset/Requests`, { headers: { Authorization: api.authorizationHeader } })
            .then(response => setWaiting(response.data))
            .catch(() => undefined);
    }, [ api ]);

    useEffect(() => {
        load();
        const timer = window.setInterval(load, POLL_MS);
        return () => window.clearInterval(timer);
    }, [ load ]);

    const approve = async (item: Waiting) => {
        if (!api) return;
        const code = (codes[item.Id] ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
        setBusy(item.Id);
        setMessage(null);
        try {
            const response = await api.axiosInstance.post<{ UserName: string }>(
                `${api.basePath}/Khylo/PasswordReset/Approve`,
                { Code: code },
                { headers: { Authorization: api.authorizationHeader } }
            );
            setMessage({ severity: 'success', text: `Approved. ${response.data.UserName} can choose a new password on the sign-in page now.` });
            setCodes(c => ({ ...c, [item.Id]: '' }));
            load();
        } catch (err) {
            const status = (err as { response?: { status?: number } }).response?.status;
            setMessage({
                severity: 'error',
                text: status === 429 ?
                    'Too many wrong codes. Try again in a few minutes.' :
                    'That code didn\'t match a waiting item. Ask them to read it again (codes last 10 minutes).'
            });
        } finally {
            setBusy(null);
        }
    };

    const deny = async (item: Waiting) => {
        if (!api) return;
        setBusy(item.Id);
        try {
            await api.axiosInstance.delete(`${api.basePath}/Khylo/PasswordReset/Requests/${item.Id}`, { headers: { Authorization: api.authorizationHeader } });
            setMessage({ severity: 'success', text: `Turned down the item for ${item.UserName}.` });
            load();
        } catch {
            setMessage({ severity: 'error', text: 'Couldn\'t turn it down. It may have run out already.' });
        } finally {
            setBusy(null);
        }
    };

    if (waiting.length === 0 && !message) return null;

    return (
        <Box sx={{ mb: 2, p: 2, border: `1px solid ${KHYLO_COLORS.borderSubtle}`, borderRadius: 2 }}>
            <Typography variant='body2' sx={{ fontWeight: 700, color: KHYLO_COLORS.textPrimary }}>Password reset requests</Typography>
            <Typography variant='body2' sx={{ color: KHYLO_COLORS.textSecondary, mb: 1.5 }}>
                Someone chose Forgot password and got a code. Approve only if they asked you: type the code they read out to you.
            </Typography>
            <Stack spacing={1.5}>
                {waiting.map(item => (
                    <Box key={item.Id} sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1.5 }}>
                        <Box sx={{ flex: 1, minWidth: 220 }}>
                            <Typography variant='body2' sx={{ fontWeight: 600, color: KHYLO_COLORS.textPrimary }}>{item.UserName}</Typography>
                            <Typography variant='caption' sx={{ color: KHYLO_COLORS.textSecondary }}>
                                {`${ago(item.RequestedAt)}, from ${item.FromDevice} (${item.FromAddress})`}
                            </Typography>
                        </Box>
                        <TextField
                            size='small'
                            label='Their code'
                            value={codes[item.Id] ?? ''}
                            onChange={e => setCodes(c => ({ ...c, [item.Id]: e.target.value }))}
                            slotProps={{ htmlInput: { maxLength: 8, autoCapitalize: 'characters', spellCheck: false } }}
                            sx={{ width: 140 }}
                        />
                        <Button
                            variant='contained'
                            size='small'
                            disabled={busy !== null || (codes[item.Id] ?? '').replace(/[^A-Za-z0-9]/g, '').length !== 6}
                            onClick={() => { void approve(item); }}
                        >
                            Approve
                        </Button>
                        <Button variant='outlined' size='small' color='inherit' disabled={busy !== null} onClick={() => { void deny(item); }}>
                            Deny
                        </Button>
                    </Box>
                ))}
            </Stack>
            {message && <Alert severity={message.severity} sx={{ mt: 1.5 }} onClose={() => setMessage(null)}>{message.text}</Alert>}
        </Box>
    );
};

export default PasswordResetRequestsCard;
