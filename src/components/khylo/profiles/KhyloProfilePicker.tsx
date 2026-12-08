import React, { useCallback, useEffect, useState, type FC, type FormEvent } from 'react';
import AddIcon from '@mui/icons-material/Add';
import CheckIcon from '@mui/icons-material/Check';
import CloseIcon from '@mui/icons-material/Close';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';

import { useApi } from 'hooks/useApi';
import { ServerConnections } from 'lib/khylo-apiclient';
import { queryClient } from 'utils/query/queryClient';
import { isKhyloDesktop, markWhosWatchingDone } from 'utils/khyloDesktop';
import './KhyloProfilePicker.scss';

interface HomeProfile {
    Id: string;
    Name: string;
    IsOwner: boolean;
    IsCurrent: boolean;
    HasPin: boolean;
    PrimaryImageTag?: string | null;
    IsKids?: boolean;
    RatingLimit?: string | null;
    NeedsGrownUp?: boolean;
    CanEditLimits?: boolean;
}

interface KidsLimits {
    MaxParentalRating: number | null;
    AllowUnrated: boolean;
    AllowLiveTv: boolean;
    Libraries: string[];
}

interface KidsOptions {
    Levels: { Score: number; Ratings: string[] }[];
    Libraries: { Id: string; Name: string; CollectionType?: string | null }[];
    OwnerHasPin: boolean;
    LiveTvAvailable?: boolean;
}

interface HomeProfiles {
    Profiles: HomeProfile[];
    CanManage: boolean;
}

// Each profile gets its own color, the same every time
const PROFILE_COLORS = [ '#d97732', '#3b82f6', '#10b981', '#a855f7', '#ef4444', '#eab308', '#14b8a6', '#ec4899' ];
const colorFor = (id: string) => PROFILE_COLORS[parseInt(id.replace(/-/g, '').slice(-4), 16) % PROFILE_COLORS.length];

/** An on/off switch with a label and a short description. */
const Toggle: FC<{ label: string; description: string; checked: boolean; onChange: (checked: boolean) => void }> = ({ label, description, checked, onChange }) => (
    <button type='button' role='switch' aria-checked={checked} className='khylo-profiles__toggle' onClick={() => onChange(!checked)}>
        <span>
            <strong>{label}</strong>
            <small>{description}</small>
        </span>
        <span className='khylo-profiles__switch' aria-hidden='true' />
    </button>
);

// 'kids' with a profile changes that profile's limits; without one it is part of adding a new kids profile
type Step = { kind: 'pick' } | { kind: 'pin'; profile: HomeProfile } | { kind: 'add' } | { kind: 'kids'; profile?: HomeProfile };

/** "Who's watching?": the household's profiles, switching between them and adding new ones. */
export interface KhyloProfilePickerProps {
    onClose: () => void;
    /** The Windows app's start screen: no close button, and nothing to pick when there is only one profile */
    startup?: boolean;
}

const PIN_KEYS = [ '1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del' ];

export const KhyloProfilePicker: FC<KhyloProfilePickerProps> = ({ onClose, startup }) => {
    const isDesktop = isKhyloDesktop();
    const { api } = useApi();
    const [ data, setData ] = useState<HomeProfiles | null>(null);
    const [ step, setStep ] = useState<Step>({ kind: 'pick' });
    const [ pin, setPin ] = useState('');
    const [ name, setName ] = useState('');
    const [ newPin, setNewPin ] = useState('');
    const [ isKids, setIsKids ] = useState(false);
    const [ kidsOptions, setKidsOptions ] = useState<KidsOptions | null>(null);
    const [ maxRating, setMaxRating ] = useState(0);
    const [ allowUnrated, setAllowUnrated ] = useState(false);
    const [ allowLiveTv, setAllowLiveTv ] = useState(false);
    const [ libraries, setLibraries ] = useState<string[]>([]);
    const [ ownerPin, setOwnerPin ] = useState('');
    const [ error, setError ] = useState<string | null>(null);
    const [ busy, setBusy ] = useState(false);

    const headers = useCallback(() => ({ Authorization: api?.authorizationHeader ?? '' }), [api]);

    const load = useCallback(async () => {
        if (!api) return;
        const response = await api.axiosInstance.get<HomeProfiles>(`${api.basePath}/Khylo/HomeProfiles`, { headers: headers() });
        setData(response.data);
    }, [ api, headers ]);

    useEffect(() => {
        load().catch(() => setError('Couldn\'t load profiles.'));
    }, [load]);

    // On the start screen there's nothing to choose when the home has one profile
    useEffect(() => {
        if (startup && data && data.Profiles.length <= 1) onClose();
    }, [ startup, data, onClose ]);

    useEffect(() => {
        if (startup) return;
        const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [ onClose, startup ]);

    const switchTo = async (profile: HomeProfile, enteredPin?: string) => {
        if (!api) return;
        if (profile.IsCurrent) {
            onClose();
            return;
        }
        setBusy(true);
        setError(null);
        try {
            const response = await api.axiosInstance.post(
                `${api.basePath}/Khylo/HomeProfiles/${profile.Id}/Switch`,
                { Pin: enteredPin ?? null },
                { headers: headers() }
            );
            // Sign this browser in as the profile, then start fresh on Home
            const apiClient = ServerConnections.currentApiClient() as unknown as {
                onAuthenticated: (client: unknown, result: unknown) => Promise<void>;
            };
            await apiClient.onAuthenticated(apiClient, response.data);
            markWhosWatchingDone();
            queryClient.clear();
            window.location.hash = '#/home';
            window.location.reload();
        } catch {
            setError(profile.HasPin ? 'That PIN isn\'t right.' : 'Couldn\'t switch profiles.');
            setPin('');
            setBusy(false);
        }
    };

    const pick = (profile: HomeProfile) => {
        if (profile.NeedsGrownUp) {
            setError(`Ask a grown-up to add a PIN to ${profile.Name}'s profile first.`);
            return;
        }
        if (profile.HasPin && !profile.IsCurrent) {
            setPin('');
            setError(null);
            setStep({ kind: 'pin', profile });
        } else {
            void switchTo(profile);
        }
    };

    // A kids profile picks its ratings and libraries on a second page
    const openKids = async () => {
        if (!api) return;
        setError(null);
        setBusy(true);
        try {
            const response = await api.axiosInstance.get<KidsOptions>(`${api.basePath}/Khylo/HomeProfiles/KidsOptions`, { headers: headers() });
            const options = response.data;
            setKidsOptions(options);
            // PG (or the closest level under it) to start with
            const start = [...options.Levels].reverse().find(level => level.Score <= 10) ?? options.Levels[0];
            setMaxRating(start?.Score ?? 0);
            setLibraries(options.Libraries.map(library => library.Id));
            setStep({ kind: 'kids' });
        } catch {
            setError('Couldn\'t load the rating options.');
        } finally {
            setBusy(false);
        }
    };

    // The same page as adding a kids profile, filled in with what the profile has now
    const editKids = async (profile: HomeProfile) => {
        if (!api) return;
        setError(null);
        setBusy(true);
        try {
            const [ options, limits ] = await Promise.all([
                api.axiosInstance.get<KidsOptions>(`${api.basePath}/Khylo/HomeProfiles/KidsOptions`, { headers: headers() }),
                api.axiosInstance.get<KidsLimits>(`${api.basePath}/Khylo/HomeProfiles/${profile.Id}/KidsLimits`, { headers: headers() })
            ]);
            setKidsOptions(options.data);
            setMaxRating(limits.data.MaxParentalRating ?? options.data.Levels[options.data.Levels.length - 1]?.Score ?? 0);
            setAllowUnrated(limits.data.AllowUnrated);
            setAllowLiveTv(limits.data.AllowLiveTv);
            setLibraries(options.data.Libraries.map(library => library.Id).filter(id => limits.data.Libraries.includes(id)));
            setStep({ kind: 'kids', profile });
        } catch {
            setError('Couldn\'t load what this profile can watch.');
        } finally {
            setBusy(false);
        }
    };

    const saveLimits = async (profile: HomeProfile) => {
        if (!api) return;
        setBusy(true);
        setError(null);
        try {
            await api.axiosInstance.post(
                `${api.basePath}/Khylo/HomeProfiles/${profile.Id}/KidsLimits`,
                { MaxParentalRating: maxRating, AllowUnrated: allowUnrated, AllowLiveTv: allowLiveTv, Libraries: libraries },
                { headers: headers() }
            );
            await load();
            setStep({ kind: 'pick' });
        } catch (err) {
            const message = (err as { response?: { data?: unknown } }).response?.data;
            setError(typeof message === 'string' ? message : 'Couldn\'t save the changes.');
        } finally {
            setBusy(false);
        }
    };

    const addProfile = async (e: FormEvent) => {
        e.preventDefault();
        if (step.kind === 'kids' && step.profile) {
            void saveLimits(step.profile);
            return;
        }
        if (!api || !name.trim()) return;
        if (isKids && step.kind === 'add') {
            void openKids();
            return;
        }
        setBusy(true);
        setError(null);
        try {
            const kids = isKids ? {
                IsKids: true,
                MaxParentalRating: maxRating,
                AllowUnrated: allowUnrated,
                AllowLiveTv: allowLiveTv,
                Libraries: libraries,
                OwnerPin: ownerPin || null
            } : {};
            await api.axiosInstance.post(`${api.basePath}/Khylo/HomeProfiles`, { Name: name.trim(), Pin: newPin || null, ...kids }, { headers: headers() });
            setName('');
            setNewPin('');
            setIsKids(false);
            setOwnerPin('');
            await load();
            setStep({ kind: 'pick' });
        } catch (err) {
            const message = (err as { response?: { data?: unknown } }).response?.data;
            setError(typeof message === 'string' ? message : 'Couldn\'t add the profile.');
        } finally {
            setBusy(false);
        }
    };

    const openAdd = () => {
        setError(null);
        // Nothing carried over from changing another profile's limits
        setAllowUnrated(false);
        setAllowLiveTv(false);
        setStep({ kind: 'add' });
    };

    const backToAdd = () => {
        setError(null);
        setStep({ kind: 'add' });
    };

    // On the Windows app's PIN pad the fourth digit signs in, like on the TV
    useEffect(() => {
        if (isDesktop && step.kind === 'pin' && pin.length === 4 && !busy) void switchTo(step.profile, pin);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [ isDesktop, step, pin ]);

    const submitPin = (e: FormEvent) => {
        e.preventDefault();
        if (step.kind === 'pin') void switchTo(step.profile, pin);
    };

    const avatar = (profile: HomeProfile, size: 'large' | 'small' = 'large') => (
        <span className={`khylo-profiles__avatar khylo-profiles__avatar--${size}`} style={{ background: colorFor(profile.Id) }}>
            {profile.PrimaryImageTag && api ? (
                <img src={`${api.basePath}/Users/${profile.Id}/Images/Primary?tag=${profile.PrimaryImageTag}&maxWidth=300`} alt='' />
            ) : profile.Name.charAt(0).toUpperCase()}
        </span>
    );

    return (
        <div className={startup ? 'khylo-profiles khylo-profiles--startup' : 'khylo-profiles'} role='dialog' aria-modal='true' aria-label='Profiles'>
            {!startup && <button type='button' className='khylo-profiles__close' onClick={onClose} aria-label='Close'><CloseIcon /></button>}

            {step.kind === 'pick' && (
                <>
                    <h1 className='khylo-profiles__title'>Who&apos;s watching?</h1>
                    {!data && !error && <p className='khylo-profiles__hint'>Loading…</p>}
                    <div className='khylo-profiles__grid'>
                        {data?.Profiles.map(profile => (
                            <div key={profile.Id} className='khylo-profiles__cell'>
                                <button type='button' className='khylo-profiles__profile' onClick={() => pick(profile)} disabled={busy}>
                                    {avatar(profile)}
                                    <span className='khylo-profiles__name'>
                                        {profile.Name}
                                        {(profile.HasPin || profile.NeedsGrownUp) && <LockOutlinedIcon className='khylo-profiles__lock' />}
                                    </span>
                                    {profile.IsKids && <span className='khylo-profiles__kids' title={profile.RatingLimit ? `Up to ${profile.RatingLimit}` : undefined}>Kids</span>}
                                    {profile.IsCurrent && <span className='khylo-profiles__current'>Watching now</span>}
                                </button>
                                {profile.CanEditLimits && (
                                    <button type='button' className='khylo-profiles__edit' onClick={() => { void editKids(profile); }} disabled={busy}>
                                        Change limits
                                    </button>
                                )}
                            </div>
                        ))}
                        {data?.CanManage && (
                            <button type='button' className='khylo-profiles__profile' onClick={openAdd}>
                                <span className='khylo-profiles__avatar khylo-profiles__avatar--large khylo-profiles__avatar--add'><AddIcon /></span>
                                <span className='khylo-profiles__name'>Add profile</span>
                            </button>
                        )}
                    </div>
                    {error && <p className='khylo-profiles__error'>{error}</p>}
                </>
            )}

            {step.kind === 'pin' && (
                <form className='khylo-profiles__form' onSubmit={submitPin}>
                    {avatar(step.profile, 'small')}
                    <h1 className='khylo-profiles__title'>{`Enter ${step.profile.Name}'s PIN`}</h1>
                    <input
                        // On the Windows app's PIN pad the field is still there for typing, but the boxes show it
                        className={`khylo-profiles__input khylo-profiles__input--pin${isDesktop ? ' khylo-profiles__input--offscreen' : ''}`}
                        value={pin}
                        onChange={e => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                        inputMode='numeric'
                        type='password'
                        autoComplete='off'
                        // eslint-disable-next-line jsx-a11y/no-autofocus
                        autoFocus
                        aria-label='PIN'
                    />
                    {isDesktop && (
                        <div className='khylo-profiles__pinpad'>
                            <div className='khylo-profiles__pinboxes' aria-hidden='true'>
                                {[ 0, 1, 2, 3 ].map(i => (
                                    <span key={i} className={`khylo-profiles__pinbox${i === pin.length ? ' khylo-profiles__pinbox--next' : ''}${i < pin.length ? ' khylo-profiles__pinbox--filled' : ''}`} />
                                ))}
                            </div>
                            <div className='khylo-profiles__keys'>
                                {PIN_KEYS.map((key, i) => (key ? (
                                    <button
                                        key={key}
                                        type='button'
                                        className={`khylo-profiles__key${key === 'del' ? ' khylo-profiles__key--del' : ''}`}
                                        aria-label={key === 'del' ? 'Delete' : key}
                                        disabled={busy}
                                        onClick={() => setPin(p => (key === 'del' ? p.slice(0, -1) : (p + key).slice(0, 4)))}
                                    >
                                        {key === 'del' ? '⌫' : key}
                                    </button>
                                    // eslint-disable-next-line react/no-array-index-key
                                ) : <span key={`blank-${i}`} />))}
                            </div>
                        </div>
                    )}
                    {error && <p className='khylo-profiles__error'>{error}</p>}
                    <div className='khylo-profiles__actions'>
                        <button type='button' className='khylo-profiles__secondary' onClick={() => setStep({ kind: 'pick' })}>Back</button>
                        <button type='submit' className='khylo-profiles__primary' disabled={pin.length !== 4 || busy}>Continue</button>
                    </div>
                </form>
            )}

            {step.kind === 'add' && (
                <form className='khylo-profiles__form' onSubmit={e => { void addProfile(e); }}>
                    <h1 className='khylo-profiles__title'>Add a profile</h1>
                    <p className='khylo-profiles__hint'>For someone in your home. They get their own Continue watching, history and collections.</p>
                    <label className='khylo-profiles__label' htmlFor='khyloProfileName'>Name</label>
                    <input
                        id='khyloProfileName'
                        className='khylo-profiles__input'
                        value={name}
                        onChange={e => setName(e.target.value)}
                        maxLength={40}
                        // eslint-disable-next-line jsx-a11y/no-autofocus
                        autoFocus
                    />
                    <label className='khylo-profiles__label' htmlFor='khyloProfilePin'>PIN (optional)</label>
                    <input
                        id='khyloProfilePin'
                        className='khylo-profiles__input'
                        value={newPin}
                        onChange={e => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                        inputMode='numeric'
                        placeholder='4 digits, needed to switch into this profile'
                    />
                    <Toggle label='Kids profile' description='Only shows and movies with the ratings you pick' checked={isKids} onChange={setIsKids} />
                    {error && <p className='khylo-profiles__error'>{error}</p>}
                    <div className='khylo-profiles__actions'>
                        <button type='button' className='khylo-profiles__secondary' onClick={() => setStep({ kind: 'pick' })}>Cancel</button>
                        <button type='submit' className='khylo-profiles__primary' disabled={!name.trim() || (newPin.length > 0 && newPin.length !== 4) || busy}>{isKids ? 'Next' : 'Add profile'}</button>
                    </div>
                </form>
            )}

            {step.kind === 'kids' && kidsOptions && (
                <form className='khylo-profiles__form khylo-profiles__form--wide' onSubmit={e => { void addProfile(e); }}>
                    <h1 className='khylo-profiles__title'>{`What can ${step.profile?.Name ?? name.trim()} watch?`}</h1>
                    <p className='khylo-profiles__hint'>{step.profile ? 'Changes apply straight away.' : 'You can change this later.'}</p>
                    <div className='khylo-profiles__columns'>
                        <fieldset className='khylo-profiles__group'>
                            <legend>Ratings</legend>
                            {kidsOptions.Levels.map(level => (
                                <button
                                    key={level.Score}
                                    type='button'
                                    className={`khylo-profiles__check${level.Score <= maxRating ? ' is-checked' : ''}`}
                                    onClick={() => setMaxRating(level.Score)}
                                >
                                    <span className='khylo-profiles__checkmark'><CheckIcon /></span>
                                    {level.Ratings.join(' · ')}
                                </button>
                            ))}
                            <Toggle label='Unrated (NR)' description='Movies and shows with no rating' checked={allowUnrated} onChange={setAllowUnrated} />
                        </fieldset>
                        <fieldset className='khylo-profiles__group'>
                            <legend>Libraries</legend>
                            {kidsOptions.Libraries.map(library => {
                                const checked = libraries.includes(library.Id);
                                return (
                                    <button
                                        key={library.Id}
                                        type='button'
                                        className={`khylo-profiles__check${checked ? ' is-checked' : ''}`}
                                        onClick={() => setLibraries(checked ? libraries.filter(id => id !== library.Id) : [ ...libraries, library.Id ])}
                                    >
                                        <span className='khylo-profiles__checkmark'><CheckIcon /></span>
                                        {library.Name}
                                    </button>
                                );
                            })}
                            {kidsOptions.LiveTvAvailable !== false && <Toggle label='Live TV' description='Channels from your TV service' checked={allowLiveTv} onChange={setAllowLiveTv} />}
                            {!step.profile && !kidsOptions.OwnerHasPin && (
                                <>
                                    <label className='khylo-profiles__label' htmlFor='khyloOwnerPin'>Required: a PIN for your own profile, so kids can&apos;t switch into it</label>
                                    <input
                                        id='khyloOwnerPin'
                                        className='khylo-profiles__input'
                                        value={ownerPin}
                                        onChange={e => setOwnerPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                                        inputMode='numeric'
                                        type='password'
                                        autoComplete='off'
                                        placeholder='4 digits'
                                    />
                                </>
                            )}
                        </fieldset>
                    </div>
                    {error && <p className='khylo-profiles__error'>{error}</p>}
                    <div className='khylo-profiles__actions'>
                        <button type='button' className='khylo-profiles__secondary' onClick={step.profile ? () => setStep({ kind: 'pick' }) : backToAdd}>Back</button>
                        <button
                            type='submit'
                            className='khylo-profiles__primary'
                            disabled={busy || libraries.length === 0 || (!step.profile && !kidsOptions.OwnerHasPin && ownerPin.length !== 4)}
                        >
                            {step.profile ? 'Save' : 'Add kids profile'}
                        </button>
                    </div>
                </form>
            )}
        </div>
    );
};
