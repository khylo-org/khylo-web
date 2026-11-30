import React, { FC, useCallback, useEffect, useMemo, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import FormControlLabel from '@mui/material/FormControlLabel';
import MenuItem from '@mui/material/MenuItem';
import Radio from '@mui/material/Radio';
import RadioGroup from '@mui/material/RadioGroup';
import Stack from '@mui/material/Stack';
import Switch from '@mui/material/Switch';
import TextField from '@mui/material/TextField';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import { useNavigate } from 'react-router-dom';

import { ChannelPicker } from 'apps/dashboard/features/livetv/components/ChannelPicker';
import {
    type PlaylistInfo,
    type Selection,
    LARGE_LINEUP,
    countSelected,
    groupChannels,
    toSelectionBody
} from 'apps/dashboard/features/livetv/utils/channelSelection';
import { hasAdmin, setupRequest, setupUpload, signInWatcher, signInWith, watcherRequest } from '../setupSession';

/* ── Shapes from the server ─────────────────────────────────────────────── */

interface HardwareOption { Type: string; Name: string; Works: boolean }
interface HardwareDetection { Options: HardwareOption[]; Current: string }
interface Profile { Id: string; Name: string; IsKids: boolean }
interface Account { Id: string; Name: string }
/** The admin set up on the earlier step; ManagesOnly when it isn't also used for watching. */
interface Admin extends Account { ManagesOnly: boolean }
interface KidsLevel { Score: number; Ratings: string[] }
interface KidsOptions { Levels: KidsLevel[]; OwnerHasPin: boolean }
interface SourceUser { Id: string; Name: string; NeedsPin: boolean }
interface Tuner { Url: string; FriendlyName?: string; DeviceId?: string; Type?: string }

/* ── Small building blocks ─────────────────────────────────────────────── */

const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');

const StepHeader: FC<{ title: string; text: string }> = ({ title, text }) => (
    <Box sx={{ mb: 3 }}>
        <Typography component='h1' sx={{ fontSize: '1.6rem', fontWeight: 700, mb: 1 }}>{title}</Typography>
        <Typography sx={{ opacity: 0.75, lineHeight: 1.6 }}>{text}</Typography>
    </Box>
);

interface StepProps {
    onNext: () => void;
}

/* ── 1. Playback ───────────────────────────────────────────────────────── */

const AWAY_LIMITS = [
    { value: 4_000_000, label: '4 Mbps · data saver' },
    { value: 8_000_000, label: '8 Mbps · sharp 1080p (recommended)' },
    { value: 15_000_000, label: '15 Mbps · high quality' },
    { value: 25_000_000, label: '25 Mbps · 4K' },
    { value: 0, label: 'No limit' }
];

const PlaybackStep: FC<StepProps> = ({ onNext }) => {
    const [ detection, setDetection ] = useState<HardwareDetection | null>(null);
    const [ hardware, setHardware ] = useState('none');
    const [ away, setAway ] = useState(8_000_000);
    const [ saving, setSaving ] = useState(false);
    const [ error, setError ] = useState<string | null>(null);

    useEffect(() => {
        setupRequest<HardwareDetection>('GET', '/Khylo/Setup/Hardware')
            .then(d => {
                setDetection(d);
                setHardware(d.Options.find(o => o.Works)?.Type ?? 'none');
            })
            .catch(() => setDetection({ Options: [], Current: 'none' }));
        setupRequest<{ RemoteClientBitrateLimit?: number }>('GET', '/System/Configuration')
            .then(c => setAway(c.RemoteClientBitrateLimit ?? 8_000_000))
            .catch(() => { /* keep the default */ });
    }, []);

    const save = async () => {
        setSaving(true);
        setError(null);
        try {
            await setupRequest('POST', '/Khylo/Setup/Hardware', { Type: hardware, Name: '', Works: true });
            const config = await setupRequest<Record<string, unknown>>('GET', '/System/Configuration');
            await setupRequest('POST', '/System/Configuration', { ...config, RemoteClientBitrateLimit: away });
            onNext();
        } catch (e) {
            setError(errorText(e));
            setSaving(false);
        }
    };

    const working = detection?.Options.filter(o => o.Works) ?? [];

    return (
        <>
            <StepHeader
                title='Playback'
                text='When a TV or phone can’t play a file as it is, Khylo converts it on the fly. Graphics hardware does that far faster and quieter than the processor.'
            />
            <Typography sx={{ fontWeight: 600, mb: 1 }}>Converting video</Typography>
            {!detection ? (
                <Stack direction='row' spacing={1.5} alignItems='center' sx={{ mb: 3 }}>
                    <CircularProgress size={18} />
                    <Typography sx={{ opacity: 0.75 }}>Checking what this computer has…</Typography>
                </Stack>
            ) : (
                <RadioGroup value={hardware} onChange={e => setHardware(e.target.value)} sx={{ mb: 3 }}>
                    {working.map(o => (
                        <FormControlLabel key={o.Type} value={o.Type} control={<Radio />} label={`${o.Name} (found)`} />
                    ))}
                    <FormControlLabel value='none' control={<Radio />} label='The processor (no graphics hardware)' />
                    {working.length === 0 && (
                        <Typography variant='body2' sx={{ opacity: 0.7, ml: 4 }}>
                            No graphics hardware Khylo can use was found. You can change this later in Dashboard → Transcoding.
                        </Typography>
                    )}
                </RadioGroup>
            )}

            <Typography sx={{ fontWeight: 600, mb: 1 }}>Watching away from home</Typography>
            <Typography variant='body2' sx={{ opacity: 0.75, mb: 1.5 }}>
                Phones and hotel Wi-Fi can’t always keep up with full quality. Away from home, video stays at this rate and music is sent at 256 kbps. At home you always get full quality.
            </Typography>
            <TextField select size='small' value={away} onChange={e => setAway(Number(e.target.value))} sx={{ minWidth: 320, mb: 2 }}>
                {AWAY_LIMITS.map(l => <MenuItem key={l.value} value={l.value}>{l.label}</MenuItem>)}
            </TextField>

            {error && <Alert severity='error' sx={{ mb: 2 }}>{error}</Alert>}
            <StepButtons onNext={() => { void save(); }} nextLabel={saving ? 'Saving…' : 'Next'} disabled={saving || !detection} />
        </>
    );
};

/* ── 2. Household ──────────────────────────────────────────────────────── */

interface HouseholdProps {
    onProfiles: (p: Profile[]) => void;
    admin: Admin | null;
    watcher: Account | null;
    onWatcher: (account: Account) => void;
}

/** Whether the admin account is also used for watching; if not, makes the one that is. */
const WatchAccountChoice: FC<{ admin: Admin; separate: boolean; onChoose: (separate: boolean) => void; onWatcher: (account: Account) => void }> = ({ admin, separate, onChoose, onWatcher }) => {
    const [ name, setName ] = useState('');
    const [ password, setPassword ] = useState('');
    const [ confirm, setConfirm ] = useState('');
    const [ busy, setBusy ] = useState(false);
    const [ error, setError ] = useState<string | null>(null);

    const create = async () => {
        setBusy(true);
        setError(null);
        try {
            const created = await setupRequest<Account>('POST', '/Khylo/HomeProfiles/Admin/WatchAccount', { Name: name.trim(), Password: password });
            await signInWatcher(created.Name, password);
            onWatcher(created);
        } catch (e) {
            setError(errorText(e));
            setBusy(false);
        }
    };

    return (
        <Box sx={{ mb: 3 }}>
            <Typography sx={{ fontWeight: 600, mb: 0.5 }}>Will you watch with this account too?</Typography>
            <RadioGroup value={separate ? 'separate' : 'same'} onChange={(_, v) => onChoose(v === 'separate')}>
                <FormControlLabel value='same' control={<Radio />} label={`Yes, I’ll watch with ${admin.Name} too`} />
                <FormControlLabel value='separate' control={<Radio />} label={`No, keep ${admin.Name} just for managing the server`} />
            </RadioGroup>
            {separate && (
                <Stack spacing={1.5} sx={{ mt: 1, maxWidth: 420 }}>
                    <Typography variant='body2' sx={{ opacity: 0.75 }}>
                        {`Make your own account for watching. TVs and phones sign in with it, so they can’t change the server. Keep ${admin.Name}’s password somewhere safe.`}
                    </Typography>
                    <TextField size='small' label='Your name' value={name} onChange={e => setName(e.target.value)} />
                    <TextField size='small' type='password' label='Password' helperText='At least 8 characters.' value={password} onChange={e => setPassword(e.target.value)} />
                    <TextField size='small' type='password' label='Password again' value={confirm} error={Boolean(confirm) && confirm !== password} onChange={e => setConfirm(e.target.value)} />
                    {error && <Alert severity='error'>{error}</Alert>}
                    <Box>
                        <Button variant='contained' disabled={busy || !name.trim() || password.length < 8 || password !== confirm} onClick={() => { void create(); }}>Create my account</Button>
                    </Box>
                </Stack>
            )}
        </Box>
    );
};

/** After a reload, when the admin only manages the server: setup needs the watching account's sign-in again. */
const WatcherSignIn: FC<{ admin: Admin; onWatcher: (account: Account) => void }> = ({ admin, onWatcher }) => {
    const [ username, setUsername ] = useState('');
    const [ password, setPassword ] = useState('');
    const [ error, setError ] = useState<string | null>(null);

    const submit = async () => {
        setError(null);
        try {
            await signInWatcher(username, password);
            const me = await watcherRequest<Account>('GET', '/Users/Me');
            if (me.Id === admin.Id) throw new Error('That’s the managing account. Sign in with your own.');
            onWatcher(me);
        } catch (e) {
            setError(errorText(e));
        }
    };

    return (
        <Stack spacing={1.5} sx={{ maxWidth: 420, mb: 3 }}>
            <Typography variant='body2' sx={{ opacity: 0.75 }}>Sign in with your own account to add profiles and sign TVs in.</Typography>
            <TextField size='small' label='Your name' value={username} onChange={e => setUsername(e.target.value)} />
            <TextField size='small' type='password' label='Password' value={password} onChange={e => setPassword(e.target.value)} />
            {error && <Alert severity='error'>{error}</Alert>}
            <Box>
                <Button variant='outlined' disabled={!username} onClick={() => { void submit(); }}>Sign in</Button>
            </Box>
        </Stack>
    );
};

const HouseholdStep: FC<StepProps & HouseholdProps> = ({ onNext, onProfiles, admin, watcher, onWatcher }) => {
    const [ profiles, setProfiles ] = useState<Profile[]>([]);
    const [ kidsOptions, setKidsOptions ] = useState<KidsOptions | null>(null);
    const [ name, setName ] = useState('');
    const [ isKids, setIsKids ] = useState(false);
    const [ level, setLevel ] = useState<number | ''>('');
    const [ ownerPin, setOwnerPin ] = useState('');
    const [ busy, setBusy ] = useState(false);
    const [ error, setError ] = useState<string | null>(null);
    const [ wantsSeparate, setWantsSeparate ] = useState(false);

    // The home belongs to whoever watches: the admin, or the account made for that
    const separate = Boolean(admin?.ManagesOnly);
    const request = separate ? watcherRequest : setupRequest;
    const ready = Boolean(admin) && (!separate || Boolean(watcher));
    // Chosen but not made yet: nothing goes into the admin's home in the meantime
    const choosing = !separate && wantsSeparate;

    const load = useCallback(async () => {
        const result = await request<{ Profiles: Profile[] }>('GET', '/Khylo/HomeProfiles');
        setProfiles(result.Profiles);
        onProfiles(result.Profiles);
    }, [ onProfiles, request ]);

    useEffect(() => {
        if (!ready) return;
        load().catch(e => setError(errorText(e)));
        request<KidsOptions>('GET', '/Khylo/HomeProfiles/KidsOptions').then(setKidsOptions).catch(() => { /* kids profiles need these */ });
    }, [ load, ready, request ]);

    const add = async () => {
        setBusy(true);
        setError(null);
        try {
            await request('POST', '/Khylo/HomeProfiles', {
                Name: name.trim(),
                IsKids: isKids,
                MaxParentalRating: isKids ? level : null,
                AllowUnrated: false,
                AllowLiveTv: false,
                OwnerPin: isKids && !kidsOptions?.OwnerHasPin ? ownerPin : null
            });
            if (isKids && kidsOptions && !kidsOptions.OwnerHasPin) setKidsOptions({ ...kidsOptions, OwnerHasPin: true });
            setName('');
            setIsKids(false);
            setLevel('');
            await load();
        } catch (e) {
            setError(errorText(e));
        } finally {
            setBusy(false);
        }
    };

    const needsPin = isKids && kidsOptions && !kidsOptions.OwnerHasPin;
    const canAdd = name.trim() && (!isKids || level !== '') && (!needsPin || /^\d{4}$/.test(ownerPin));
    let nextLabel = profiles.length > 1 ? 'Next' : 'Skip for now';
    if (separate && !watcher) nextLabel = 'Skip for now';

    return (
        <>
            <StepHeader
                title='Your household'
                text='Give everyone at home their own profile, with their own Continue Watching, history and favorites. Kids profiles only show what you allow.'
            />
            {admin && !separate && <WatchAccountChoice admin={admin} separate={wantsSeparate} onChoose={setWantsSeparate} onWatcher={onWatcher} />}
            {admin && separate && watcher && (
                <Alert severity='success' sx={{ mb: 2 }}>{`${watcher.Name} is your account for watching. ${admin.Name} only manages the server.`}</Alert>
            )}
            {admin && separate && !watcher && <WatcherSignIn admin={admin} onWatcher={onWatcher} />}

            {ready && !choosing && (
                <>
                    {profiles.filter(p => p.Name).map(p => (
                        <Typography key={p.Id} sx={{ mb: 0.5 }}>• {p.Name}{p.IsKids ? ' (kids)' : ''}</Typography>
                    ))}
                    <Stack spacing={1.5} sx={{ mt: 2, mb: 3, maxWidth: 420 }}>
                        <TextField size='small' label='Name' value={name} onChange={e => setName(e.target.value)} />
                        <FormControlLabel control={<Switch checked={isKids} onChange={e => setIsKids(e.target.checked)} />} label='Kids profile' />
                        {isKids && (
                            <TextField select size='small' label='Can watch up to' value={level} onChange={e => setLevel(Number(e.target.value))}>
                                {(kidsOptions?.Levels ?? []).map(l => <MenuItem key={l.Score} value={l.Score}>{l.Ratings.join(', ')}</MenuItem>)}
                            </TextField>
                        )}
                        {needsPin && (
                            <TextField
                                size='small'
                                label='A 4-digit PIN for your own profile'
                                helperText='So kids can’t switch into your profile.'
                                value={ownerPin}
                                onChange={e => setOwnerPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                            />
                        )}
                        <Box>
                            <Button variant='outlined' disabled={!canAdd || busy} onClick={() => { void add(); }}>Add profile</Button>
                        </Box>
                    </Stack>
                </>
            )}
            {error && <Alert severity='error' sx={{ mb: 2 }}>{error}</Alert>}
            <StepButtons onNext={onNext} nextLabel={nextLabel} disabled={choosing} />
        </>
    );
};

/* ── 3. Import ─────────────────────────────────────────────────────────── */

type Source = 'Plex' | 'Khylo';

const PLEX_TOKEN_HELP = 'In Plex Web, open any movie, choose ⋯ → Get Info → View XML; the token is the X-Plex-Token at the end of the address.';

const ImportStep: FC<StepProps & { profiles: Profile[]; mainId: string | null }> = ({ onNext, profiles, mainId }) => {
    const [ source, setSource ] = useState<Source | null>(null);
    const [ url, setUrl ] = useState('');
    const [ token, setToken ] = useState('');
    const [ users, setUsers ] = useState<SourceUser[] | null>(null);
    const [ targets, setTargets ] = useState<Record<string, string>>({});
    const [ pins, setPins ] = useState<Record<string, string>>({});
    const [ busy, setBusy ] = useState(false);
    const [ started, setStarted ] = useState(false);
    const [ error, setError ] = useState<string | null>(null);

    const kind = source === 'Plex' ? 'Plex' : 'Khylo';
    const people = profiles.filter(p => p.Id);

    const connect = async () => {
        setBusy(true);
        setError(null);
        try {
            const found = await setupRequest<SourceUser[]>('POST', '/Khylo/Import/Users', { Source: kind, Url: url, Token: token });
            setUsers(found);
            const initial: Record<string, string> = {};
            found.forEach((u, i) => {
                const same = people.find(p => p.Name.toLowerCase() === u.Name.toLowerCase());
                initial[u.Id] = same?.Id ?? (i === 0 && mainId ? mainId : '');
            });
            setTargets(initial);
        } catch (e) {
            setError(errorText(e));
        } finally {
            setBusy(false);
        }
    };

    const start = async () => {
        if (!users) return;
        setBusy(true);
        setError(null);
        try {
            await setupRequest('POST', '/Khylo/Import/Start', {
                Source: kind,
                Url: url,
                Token: token,
                DryRun: false,
                Users: users
                    .filter(u => targets[u.Id])
                    .map(u => ({ SourceUserId: u.Id, SourceUserName: u.Name, KhyloUserId: targets[u.Id], Pin: pins[u.Id] || null }))
            });
            setStarted(true);
        } catch (e) {
            setError(errorText(e));
        } finally {
            setBusy(false);
        }
    };

    return (
        <>
            <StepHeader
                title='Moving from Plex or another server?'
                text='Bring everyone’s history with you: what they’ve watched, where they stopped, the music they play and their favorites. Nothing newer in Khylo is ever replaced.'
            />
            <ToggleButtonGroup exclusive size='small' value={source} onChange={(_, v: Source | null) => setSource(v)} sx={{ mb: 2 }}>
                <ToggleButton value='Plex'>Plex</ToggleButton>
                <ToggleButton value='Khylo'>Another server</ToggleButton>
            </ToggleButtonGroup>

            {source && !started && (
                <Stack spacing={1.5} sx={{ maxWidth: 560, mb: 2 }}>
                    <TextField size='small' label='Server address' placeholder={source === 'Plex' ? '192.168.1.10:32400' : '192.168.1.10:8096'} value={url} onChange={e => setUrl(e.target.value)} />
                    <TextField
                        size='small'
                        type='password'
                        label={source === 'Plex' ? 'Plex token' : 'API key'}
                        value={token}
                        onChange={e => setToken(e.target.value)}
                        helperText={source === 'Plex' ? PLEX_TOKEN_HELP : `In ${source}, add an API key under Dashboard → API Keys.`}
                    />
                    <Box>
                        <Button variant='outlined' disabled={!url.trim() || !token.trim() || busy} onClick={() => { void connect(); }}>
                            {busy && !users ? 'Connecting…' : 'Connect'}
                        </Button>
                    </Box>
                </Stack>
            )}

            {users && !started && (
                <Stack spacing={1.25} sx={{ mb: 2 }}>
                    <Typography sx={{ fontWeight: 600 }}>Who goes where</Typography>
                    {users.map(u => (
                        <Stack key={u.Id} direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ sm: 'center' }}>
                            <Typography sx={{ width: 180 }}>{u.Name}</Typography>
                            <TextField select size='small' value={targets[u.Id] ?? ''} onChange={e => setTargets(t => ({ ...t, [u.Id]: e.target.value }))} sx={{ minWidth: 220 }}>
                                <MenuItem value=''>Don’t import</MenuItem>
                                {people.map(p => <MenuItem key={p.Id} value={p.Id}>{p.Name}</MenuItem>)}
                            </TextField>
                            {u.NeedsPin && (
                                <TextField size='small' type='password' label='Their Plex PIN' value={pins[u.Id] ?? ''} onChange={e => setPins(p => ({ ...p, [u.Id]: e.target.value }))} sx={{ width: 150 }} />
                            )}
                        </Stack>
                    ))}
                    <Typography variant='body2' sx={{ opacity: 0.7 }}>Need someone else? Go back and add a profile for them.</Typography>
                    <Box>
                        <Button variant='contained' disabled={busy || !Object.values(targets).some(Boolean)} onClick={() => { void start(); }}>Import</Button>
                    </Box>
                </Stack>
            )}

            {started && (
                <Alert severity='success' sx={{ mb: 2 }}>
                    Importing in the background. Carry on with setup; you can see how it went in Dashboard → Import Watch History.
                </Alert>
            )}
            {error && <Alert severity='error' sx={{ mb: 2 }}>{error}</Alert>}
            <StepButtons onNext={onNext} nextLabel={started ? 'Next' : 'Skip for now'} />
        </>
    );
};

/* ── 4. Khylo TV ───────────────────────────────────────────────────────── */

const KhyloTvStep: FC<StepProps> = ({ onNext }) => {
    const [ enabled, setEnabled ] = useState(true);
    const [ saving, setSaving ] = useState(false);
    const [ error, setError ] = useState<string | null>(null);

    useEffect(() => {
        setupRequest<{ Enabled: boolean }>('GET', '/LiveChannels/Status').then(s => setEnabled(s.Enabled)).catch(() => { /* default on */ });
    }, []);

    const save = async () => {
        setSaving(true);
        try {
            await setupRequest('POST', '/LiveChannels/Admin/Enabled', { Enabled: enabled });
            onNext();
        } catch (e) {
            setError(errorText(e));
            setSaving(false);
        }
    };

    return (
        <>
            <StepHeader
                title='Khylo TV'
                text='Always-on channels made from your own movies and shows: Sitcoms, Classic TV, Kids TV, ’90s Movies and more. Tune in and join whatever’s on, like real TV. Nothing streams until someone watches.'
            />
            <FormControlLabel control={<Switch checked={enabled} onChange={e => setEnabled(e.target.checked)} />} label='Make Khylo TV channels from my library' sx={{ mb: 3 }} />
            {error && <Alert severity='error' sx={{ mb: 2 }}>{error}</Alert>}
            <StepButtons onNext={() => { void save(); }} nextLabel={saving ? 'Saving…' : 'Next'} disabled={saving} />
        </>
    );
};

/* ── 5. Live TV ────────────────────────────────────────────────────────── */

const emptySelection = (): Selection => ({ groups: new Set(), included: new Set(), excluded: new Set() });

const LiveTvStep: FC<StepProps> = ({ onNext }) => {
    const [ kind, setKind ] = useState<'none' | 'iptv' | 'antenna'>('none');
    const [ url, setUrl ] = useState('');
    const [ guideUrl, setGuideUrl ] = useState('');
    const [ playlist, setPlaylist ] = useState<PlaylistInfo | null>(null);
    const [ selection, setSelection ] = useState<Selection>(emptySelection);
    const [ tuners, setTuners ] = useState<Tuner[] | null>(null);
    const [ busy, setBusy ] = useState(false);
    const [ done, setDone ] = useState<string | null>(null);
    const [ error, setError ] = useState<string | null>(null);

    const test = async () => {
        setBusy(true);
        setError(null);
        try {
            const result = await setupRequest<PlaylistInfo>('POST', '/LiveTv/TunerHosts/TestPlaylist', { Type: 'm3u', Url: url });
            setPlaylist(result);
            setSelection(emptySelection());
        } catch (e) {
            setError(errorText(e));
        } finally {
            setBusy(false);
        }
    };

    const saveIptv = async () => {
        if (!playlist) return;
        setBusy(true);
        setError(null);
        try {
            await setupRequest('POST', '/LiveTv/TunerHosts', { Type: 'm3u', Url: url, ...toSelectionBody(playlist, selection) });
            if (guideUrl.trim()) {
                await setupRequest('POST', '/LiveTv/ListingProviders', { Type: 'xmltv', Path: guideUrl.trim(), EnableAllTuners: true });
            }
            setDone('Your channels are being added, and the guide fills in over the next few minutes.');
        } catch (e) {
            setError(errorText(e));
        } finally {
            setBusy(false);
        }
    };

    const uploadGuide = async (file: File) => {
        setBusy(true);
        setError(null);
        try {
            const saved = await setupUpload<{ Path: string }>('/LiveTv/ListingProviders/Xmltv/Upload', file);
            setGuideUrl(saved.Path);
        } catch (e) {
            setError(errorText(e));
        } finally {
            setBusy(false);
        }
    };

    const discover = async () => {
        setBusy(true);
        setError(null);
        try {
            const found = await setupRequest<Tuner[]>('GET', '/LiveTv/Tuners/Discover?newDevicesOnly=true');
            setTuners(found.filter(t => t.Type === 'hdhomerun'));
        } catch (e) {
            setError(errorText(e));
        } finally {
            setBusy(false);
        }
    };

    const addTuner = async (tuner: Tuner) => {
        setBusy(true);
        try {
            await setupRequest('POST', '/LiveTv/TunerHosts', { Type: 'hdhomerun', Url: tuner.Url, DeviceId: tuner.DeviceId, FriendlyName: tuner.FriendlyName });
            setDone(`${tuner.FriendlyName ?? 'Your tuner'} was added. Add a program guide later under Dashboard → Live TV.`);
        } catch (e) {
            setError(errorText(e));
        } finally {
            setBusy(false);
        }
    };

    const total = useMemo(() => {
        if (!playlist) return 0;
        const groups = groupChannels(playlist);
        return countSelected(groups.live.concat(groups.other), selection);
    }, [ playlist, selection ]);

    const noun = total === 1 ? 'channel' : 'channels';

    return (
        <>
            <StepHeader
                title='Live TV'
                text='Watch real live TV with a program guide, recording and Multi View, from your own TV service.'
            />
            <RadioGroup value={kind} onChange={e => setKind(e.target.value as typeof kind)} sx={{ mb: 2 }}>
                <FormControlLabel value='none' control={<Radio />} label='I don’t have a TV service' />
                <FormControlLabel value='iptv' control={<Radio />} label='An IPTV subscription (M3U playlist)' />
                <FormControlLabel value='antenna' control={<Radio />} label='An antenna or cable tuner (HDHomeRun)' />
            </RadioGroup>

            {done && <Alert severity='success' sx={{ mb: 2 }}>{done}</Alert>}

            {kind === 'iptv' && !done && (
                <Stack spacing={1.5} sx={{ mb: 2 }}>
                    <Stack direction='row' spacing={1} alignItems='flex-start'>
                        <TextField
                            size='small'
                            fullWidth
                            label='Playlist address'
                            value={url}
                            onChange={e => setUrl(e.target.value)}
                            helperText='The M3U link from your provider. Nothing is added until you choose your channels.'
                        />
                        <Button variant='outlined' disabled={!url.trim() || busy} onClick={() => { void test(); }} sx={{ minWidth: 150, height: 40, whiteSpace: 'nowrap' }}>
                            {busy && !playlist ? 'Reading…' : 'Load channels'}
                        </Button>
                    </Stack>

                    {playlist && (
                        <>
                            <Typography variant='body2' sx={{ opacity: 0.7 }}>
                                {`${playlist.TotalCount.toLocaleString()} entries found. Search for a channel or group, or tick a whole group, then add what you picked. Movies, series and adult channels are set aside at the bottom.`}
                            </Typography>
                            <Box sx={{ maxHeight: '48vh', overflowY: 'auto', pr: 0.5 }}>
                                <ChannelPicker playlist={playlist} selection={selection} onSelectionChange={setSelection} />
                            </Box>
                            {total > LARGE_LINEUP && (
                                <Alert severity='warning'>{`${total.toLocaleString()} channels is a lot. The guide takes longer to refresh; most people pick a few hundred.`}</Alert>
                            )}
                            <Stack direction='row' spacing={1} alignItems='flex-start'>
                                <TextField
                                    size='small'
                                    fullWidth
                                    label='Program guide address or file (XMLTV, optional)'
                                    value={guideUrl}
                                    onChange={e => setGuideUrl(e.target.value)}
                                    helperText='The guide link from your provider, or upload the file.'
                                />
                                <Button component='label' variant='outlined' color='inherit' disabled={busy} sx={{ minWidth: 150, height: 40, whiteSpace: 'nowrap' }}>
                                    Upload file
                                    <input
                                        hidden
                                        type='file'
                                        accept='.xml,.gz,.xmltv'
                                        onChange={e => {
                                            const file = e.target.files?.[0];
                                            e.target.value = '';
                                            if (file) void uploadGuide(file);
                                        }}
                                    />
                                </Button>
                            </Stack>
                            <Box>
                                <Button variant='contained' disabled={!total || busy} onClick={() => { void saveIptv(); }}>
                                    {busy ? 'Adding…' : `Add ${total.toLocaleString()} ${noun}`}
                                </Button>
                            </Box>
                        </>
                    )}
                </Stack>
            )}

            {kind === 'antenna' && !done && (
                <Stack spacing={1.5} sx={{ mb: 2 }}>
                    <Box>
                        <Button variant='outlined' disabled={busy} onClick={() => { void discover(); }}>{busy ? 'Searching…' : 'Find tuners on my network'}</Button>
                    </Box>
                    {tuners?.length === 0 && <Typography variant='body2' sx={{ opacity: 0.75 }}>No tuners found. You can add one by address later in Dashboard → Live TV.</Typography>}
                    {tuners?.map(t => (
                        <Stack key={t.Url} direction='row' spacing={1.5} alignItems='center'>
                            <Typography>{t.FriendlyName ?? t.Url}</Typography>
                            <Button size='small' variant='contained' disabled={busy} onClick={() => { void addTuner(t); }}>Add</Button>
                        </Stack>
                    ))}
                </Stack>
            )}

            {error && <Alert severity='error' sx={{ mb: 2 }}>{error}</Alert>}
            <StepButtons onNext={onNext} nextLabel={kind === 'none' || done ? 'Next' : 'Skip for now'} />
        </>
    );
};

/* ── 6. Devices ────────────────────────────────────────────────────────── */

const DevicesStep: FC<StepProps & { main: Account | null }> = ({ onNext, main }) => {
    const [ code, setCode ] = useState('');
    const [ approved, setApproved ] = useState(0);
    const [ busy, setBusy ] = useState(false);
    const [ error, setError ] = useState<string | null>(null);

    const approve = async () => {
        setBusy(true);
        setError(null);
        try {
            // The admin approves the code for the account that watches
            await setupRequest('POST', `/QuickConnect/Authorize?code=${encodeURIComponent(code)}&userId=${main?.Id}`);
            setApproved(n => n + 1);
            setCode('');
        } catch {
            setError('That code didn’t work. Codes only last a few minutes; check the one on the screen and try again.');
        } finally {
            setBusy(false);
        }
    };

    return (
        <>
            <StepHeader
                title='Your TVs and phones'
                text='Sign your TVs in without typing a password on the remote. Open Khylo on the TV, choose Sign in with a code, and type the code it shows here. On iPhone and iPad, enter this server’s address and sign in.'
            />
            <Stack direction='row' spacing={1.5} alignItems='center' sx={{ mb: 2 }}>
                <TextField
                    size='small'
                    label='Code from your TV'
                    value={code}
                    onChange={e => setCode(e.target.value.replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase())}
                    sx={{ width: 200 }}
                />
                <Button variant='contained' disabled={code.length !== 6 || busy || !main} onClick={() => { void approve(); }}>Sign in</Button>
            </Stack>
            <Typography variant='body2' sx={{ opacity: 0.7, mb: 2 }}>
                {main ? `Devices signed in here use ${main.Name}.` : 'To sign devices in here, go back to Your household and sign in with your own account.'}
            </Typography>
            {approved > 0 && <Alert severity='success' sx={{ mb: 2 }}>{approved === 1 ? 'Your device is signed in.' : `${approved} devices signed in.`} Add another, or carry on.</Alert>}
            {error && <Alert severity='error' sx={{ mb: 2 }}>{error}</Alert>}
            <Typography variant='body2' sx={{ opacity: 0.7, mb: 3 }}>You can sign more devices in any time from Add a device.</Typography>
            <StepButtons onNext={onNext} nextLabel='Next' />
        </>
    );
};

/* ── Navigation buttons, matching the other setup screens ──────────────── */

export const StepButtons: FC<{ onNext: () => void; nextLabel: string; disabled?: boolean }> = ({ onNext, nextLabel, disabled }) => (
    <Stack direction='row' justifyContent='space-between' sx={{ mt: 3 }}>
        <Button variant='outlined' color='inherit' startIcon={<ArrowBackIcon />} onClick={() => window.history.back()}>Previous</Button>
        <Button variant='contained' endIcon={<ArrowForwardIcon />} disabled={disabled} onClick={onNext}>{nextLabel}</Button>
    </Stack>
);

/* ── Sign-in, when setup was reloaded and lost the admin's details ─────── */

export const SignIn: FC<{ onSignedIn: () => void }> = ({ onSignedIn }) => {
    const [ username, setUsername ] = useState('');
    const [ password, setPassword ] = useState('');
    const [ error, setError ] = useState<string | null>(null);

    const submit = async () => {
        try {
            await signInWith(username, password);
            onSignedIn();
        } catch (e) {
            setError(errorText(e));
        }
    };

    return (
        <>
            <StepHeader title='Sign in to continue' text='Sign in with the admin account you just made to finish setting up Khylo.' />
            <Stack spacing={1.5} sx={{ maxWidth: 360, mb: 2 }}>
                <TextField size='small' label='Username' value={username} onChange={e => setUsername(e.target.value)} />
                <TextField size='small' type='password' label='Password' value={password} onChange={e => setPassword(e.target.value)} />
            </Stack>
            {error && <Alert severity='error' sx={{ mb: 2 }}>{error}</Alert>}
            <StepButtons onNext={() => { void submit(); }} nextLabel='Sign in' disabled={!username} />
        </>
    );
};

/* ── The page ──────────────────────────────────────────────────────────── */

const STEP_COUNT = 6;

/**
 * Khylo's own setup steps, after the basics: playback, the household, bringing history over from Plex,
 * another server, Khylo TV, Live TV and signing TVs in. Every step can be skipped and done later from
 * the Dashboard.
 */
export const Component: FC = () => {
    const navigate = useNavigate();
    const [ signedIn, setSignedIn ] = useState(hasAdmin());
    const [ step, setStep ] = useState(0);
    const [ profiles, setProfiles ] = useState<Profile[]>([]);
    const [ admin, setAdmin ] = useState<Admin | null>(null);
    const [ watcher, setWatcher ] = useState<Account | null>(null);

    useEffect(() => {
        if (!signedIn) return;
        setupRequest<Account & { Policy?: { EnableMediaPlayback?: boolean } }>('GET', '/Users/Me')
            .then(me => setAdmin({ Id: me.Id, Name: me.Name, ManagesOnly: me.Policy?.EnableMediaPlayback === false }))
            .catch(() => setSignedIn(false));
    }, [signedIn]);

    // The account that watches: the admin, unless it only manages the server
    const main: Account | null = admin?.ManagesOnly ? watcher : admin;

    // Previous goes back a step here, and out to remote access from the first one
    useEffect(() => {
        const onPop = () => setStep(s => Math.max(0, s - 1));
        if (step > 0) window.addEventListener('popstate', onPop, { once: true });
        return () => window.removeEventListener('popstate', onPop);
    }, [step]);

    const next = useCallback(() => {
        if (step + 1 >= STEP_COUNT) {
            navigate('/wizard/finish');
            return;
        }
        window.history.pushState({ khyloSetupStep: step + 1 }, '');
        setStep(step + 1);
        window.scrollTo(0, 0);
    }, [ navigate, step ]);

    const onWatcher = useCallback((account: Account) => {
        setWatcher(account);
        setProfiles([]);
        setAdmin(a => (a ? { ...a, ManagesOnly: true } : a));
    }, []);

    // Who history can be brought to: the home's profiles, or at least the account that watches
    const people = profiles.length || !main ? profiles : [ { Id: main.Id, Name: main.Name, IsKids: false } ];

    let content: React.ReactNode;
    if (!signedIn) {
        content = <SignIn onSignedIn={() => setSignedIn(true)} />;
    } else {
        content = [
            <PlaybackStep key='playback' onNext={next} />,
            <HouseholdStep key='household' onNext={next} onProfiles={setProfiles} admin={admin} watcher={watcher} onWatcher={onWatcher} />,
            <ImportStep key='import' onNext={next} profiles={people} mainId={main?.Id ?? null} />,
            <KhyloTvStep key='khylotv' onNext={next} />,
            <LiveTvStep key='livetv' onNext={next} />,
            <DevicesStep key='devices' onNext={next} main={main} />
        ][step];
    }

    return (
        <div className='page standalonePage wizardPage' style={{ position: 'relative', zIndex: 1 }}>
            <div className='padded-left padded-right padded-top'>
                <div className='ui-corner-all ui-shadow wizardContent'>
                    {signedIn && (
                        <Typography variant='body2' sx={{ opacity: 0.6, mb: 1 }}>{`Khylo setup · ${step + 1} of ${STEP_COUNT}`}</Typography>
                    )}
                    {content}
                </div>
            </div>
        </div>
    );
};

export default Component;
