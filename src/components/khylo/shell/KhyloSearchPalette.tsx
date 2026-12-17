import React, { useEffect, useMemo, useRef, useState, type FC, type ReactElement } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import classNames from 'classnames';
import SearchIcon from '@mui/icons-material/Search';
import CloseIcon from '@mui/icons-material/Close';
import HistoryIcon from '@mui/icons-material/History';
import SettingsOutlined from '@mui/icons-material/SettingsOutlined';
import CheckIcon from '@mui/icons-material/Check';
import QrCode2Outlined from '@mui/icons-material/QrCode2Outlined';
import PlayCircleOutlineIcon from '@mui/icons-material/PlayCircleOutline';
import SwitchAccountOutlined from '@mui/icons-material/SwitchAccountOutlined';
import FullscreenIcon from '@mui/icons-material/Fullscreen';
import AdminPanelSettingsOutlined from '@mui/icons-material/AdminPanelSettingsOutlined';
import SystemUpdateAltIcon from '@mui/icons-material/SystemUpdateAlt';
import MovieCreationOutlined from '@mui/icons-material/MovieCreationOutlined';

import type { BaseItemDto } from '@khylo/sdk/lib/generated-client/models/base-item-dto';
import { BaseItemKind } from '@khylo/sdk/lib/generated-client/models/base-item-kind';
import { getArtistApi } from '@khylo/sdk/lib/utils/api/artist-api';
import { getLibraryApi } from '@khylo/sdk/lib/utils/api/library-api';

import { useApi } from 'hooks/useApi';
import { useHeadOfHousehold } from 'hooks/useHeadOfHousehold';
import { playMediaItem } from '../media/mediaUtils';
import { MY_STUFF, usePlaces } from './places';
import { openShellDialog, takeSearchText } from './shellDialogs';
import './KhyloSearchPalette.scss';

const RECENT_SEARCHES_KEY = 'khylo_recent_searches';
const DEBOUNCE_MS = 220;

// Each kind of result is searched on its own, so a big music library can't crowd out movies
// (e.g. songs named "Scream" pushing Scream 2-7 off the list)
const GROUPS: { title: string; types: BaseItemKind[]; limit: number }[] = [
    { title: 'Movies', types: [ BaseItemKind.Movie ], limit: 30 },
    { title: 'TV shows', types: [ BaseItemKind.Series ], limit: 15 },
    { title: 'Episodes', types: [ BaseItemKind.Episode ], limit: 12 },
    { title: 'Collections', types: [ BaseItemKind.BoxSet ], limit: 6 },
    { title: 'Videos', types: [ BaseItemKind.Video, BaseItemKind.MusicVideo ], limit: 8 },
    { title: 'Artists', types: [ BaseItemKind.MusicArtist ], limit: 8 },
    { title: 'Albums and songs', types: [ BaseItemKind.MusicAlbum, BaseItemKind.Audio ], limit: 12 },
    { title: 'Playlists', types: [ BaseItemKind.Playlist ], limit: 8 },
    { title: 'Books and audiobooks', types: [ BaseItemKind.Book, BaseItemKind.AudioBook ], limit: 10 }
];

const KIND_NAMES: Partial<Record<BaseItemKind, string>> = {
    [BaseItemKind.Movie]: 'Movie',
    [BaseItemKind.Series]: 'TV show',
    [BaseItemKind.Episode]: 'Episode',
    [BaseItemKind.BoxSet]: 'Collection',
    [BaseItemKind.Video]: 'Video',
    [BaseItemKind.MusicVideo]: 'Music video',
    [BaseItemKind.MusicAlbum]: 'Album',
    [BaseItemKind.MusicArtist]: 'Artist',
    [BaseItemKind.Audio]: 'Song',
    [BaseItemKind.Playlist]: 'Playlist',
    [BaseItemKind.Book]: 'Book',
    [BaseItemKind.AudioBook]: 'Audiobook'
};

const SQUARE_KINDS = new Set<BaseItemKind | undefined>([ BaseItemKind.MusicAlbum, BaseItemKind.MusicArtist, BaseItemKind.Audio, BaseItemKind.Playlist ]);

interface Command {
    id: string;
    label: string;
    icon: ReactElement;
    hint?: string;
    /** Keys that get there directly: only ones that really work */
    keys?: string;
    run: () => void;
}

interface Row {
    id: string;
    group: string;
    item?: BaseItemDto;
    command?: Command;
}

/**
 * Titles that start with the search come first (so "Scream" lists the whole franchise), then titles that only contain it;
 * each group in release order.
 */
function rankResults(items: BaseItemDto[], term: string): BaseItemDto[] {
    const lower = term.toLowerCase();
    const rank = (item: BaseItemDto) => ((item.Name ?? '').toLowerCase().startsWith(lower) ? 0 : 1);
    const year = (item: BaseItemDto) => item.ProductionYear ?? Number.MAX_SAFE_INTEGER;
    return [ ...items ].sort((a, b) => rank(a) - rank(b) || year(a) - year(b));
}

function describe(item: BaseItemDto): string {
    const bits: (string | number)[] = [ KIND_NAMES[item.Type!] ?? '' ];
    if (item.Type === BaseItemKind.Episode) {
        if (item.ParentIndexNumber != null && item.IndexNumber != null) bits.push(`S${item.ParentIndexNumber} · E${item.IndexNumber}`);
    } else if (item.Type === BaseItemKind.Audio || item.Type === BaseItemKind.MusicAlbum) {
        const artist = item.AlbumArtist || item.Artists?.[0];
        if (artist) bits.push(artist);
    } else if (item.ProductionYear) {
        bits.push(item.ProductionYear);
    }
    return bits.filter(Boolean).join(' · ');
}

const readRecent = (): string[] => {
    try {
        return JSON.parse(localStorage.getItem(RECENT_SEARCHES_KEY) ?? '[]');
    } catch {
        return [];
    }
};

const toggleFullScreen = () => {
    const change = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
    change.catch(() => undefined);
};

/** Every place in the app that can be jumped to. Kids profiles don't approve codes or sign other devices in (Docs/SIGN_IN.md). */
const useCommands = (): Command[] => {
    const navigate = useNavigate();
    const { user } = useApi();
    const { canAddDevices } = useHeadOfHousehold();
    const { main, libraries } = usePlaces();
    const isAdmin = Boolean(user?.Policy?.IsAdministrator);

    return useMemo(() => {
        const toPlace = (hint?: string) => (place: { id: string; label: string; path: string; icon: ReactElement }): Command => ({
            id: place.id, label: place.label, icon: place.icon, hint, run: () => navigate(place.path)
        });
        const commands: Command[] = [
            ...main.map(toPlace()),
            ...libraries.map(toPlace('Library')),
            ...MY_STUFF.map(toPlace('My stuff')),
            { id: 'settings', label: 'Settings', icon: <SettingsOutlined />, run: () => navigate('/mypreferencesmenu') },
            { id: 'playback', label: 'Playback settings', hint: 'Settings', icon: <PlayCircleOutlineIcon />, run: () => navigate('/mypreferencesplayback') }
        ];
        if (canAddDevices) {
            commands.push(
                { id: 'approve', label: 'Add a device', hint: 'Account', icon: <CheckIcon />, run: () => navigate('/quickconnect') },
                { id: 'another', label: 'Sign in another device', hint: 'Account', icon: <QrCode2Outlined />, run: () => openShellDialog('another-device') }
            );
        }
        commands.push({ id: 'profiles', label: 'Switch profile', hint: 'Account', icon: <SwitchAccountOutlined />, run: () => openShellDialog('profiles') });
        if (isAdmin) {
            commands.push(
                { id: 'dashboard', label: 'Server dashboard', hint: 'Admin', icon: <AdminPanelSettingsOutlined />, run: () => navigate('/dashboard') },
                { id: 'updates', label: 'Check for server updates', hint: 'Admin', icon: <SystemUpdateAltIcon />, run: () => navigate('/dashboard/updates') }
            );
        }
        if (document.fullscreenEnabled) {
            commands.push({ id: 'fullscreen', label: 'Full screen', hint: 'Window', keys: 'F11', icon: <FullscreenIcon />, run: toggleFullScreen });
        }
        return commands;
    }, [ main, libraries, canAddDevices, isAdmin, navigate ]);
};

/** "Search or go anywhere": type to find a title, or jump to any place in Khylo. Arrows choose, Enter opens, Ctrl+Enter plays. */
export const KhyloSearchPalette: FC<{ onClose: () => void }> = ({ onClose }) => {
    const { api, user } = useApi();
    const navigate = useNavigate();
    const commands = useCommands();
    const inputRef = useRef<HTMLInputElement>(null);
    const listRef = useRef<HTMLDivElement>(null);

    const [ query, setQuery ] = useState(takeSearchText);
    const [ results, setResults ] = useState<Row[]>([]);
    const [ searchedFor, setSearchedFor ] = useState('');
    const [ current, setCurrent ] = useState(0);
    const [ recent, setRecent ] = useState(readRecent);
    const term = query.trim();

    // The page you came from gets its focus back
    useEffect(() => {
        const before = document.activeElement as HTMLElement | null;
        inputRef.current?.focus();
        return () => before?.focus?.();
    }, []);

    useEffect(() => {
        if (!term || !api || !user?.Id) {
            setResults([]);
            setSearchedFor('');
            return;
        }
        // Ignore answers to searches the person has already typed past
        let isCurrent = true;
        const timer = setTimeout(async () => {
            const found = await Promise.all(GROUPS.map(async group => {
                try {
                    const request = { userId: user.Id, searchTerm: term, limit: group.limit };
                    // Artists live in their own list on the server, not under a library folder
                    const response = group.types[0] === BaseItemKind.MusicArtist ?
                        await getArtistApi(api).getArtists(request) :
                        await getLibraryApi(api).getItems({ ...request, recursive: true, includeItemTypes: group.types });
                    // Only music playlists belong here: a playlist of films isn't a page of its own
                    const items = (response.data.Items || []).filter(i => i.Type !== BaseItemKind.Playlist || i.MediaType === 'Audio');
                    return rankResults(items, term).map(item => ({ id: item.Id!, group: group.title, item }));
                } catch (err) {
                    console.error('[KhyloSearch] search failed', group.title, err);
                    return [];
                }
            }));
            if (!isCurrent) return;
            setResults(found.flat());
            setSearchedFor(term);
            setCurrent(0);
        }, DEBOUNCE_MS);
        return () => {
            isCurrent = false;
            clearTimeout(timer);
        };
    }, [ term, api, user?.Id ]);

    const rows = useMemo<Row[]>(() => {
        const lower = term.toLowerCase();
        const places = commands
            .filter(c => !lower || c.label.toLowerCase().includes(lower))
            .map(command => ({ id: `go-${command.id}`, group: 'Go to', command }));
        return [ ...results, ...places ];
    }, [ results, commands, term ]);

    const isSearching = Boolean(term) && searchedFor !== term;

    const remember = () => {
        if (!term) return;
        const next = [ term, ...recent.filter(s => s.toLowerCase() !== term.toLowerCase()) ].slice(0, 8);
        setRecent(next);
        localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
    };

    const activate = (row: Row | undefined, play = false) => {
        if (!row) return;
        onClose();
        if (row.command) {
            row.command.run();
            return;
        }
        remember();
        const item = row.item!;
        if (play && item.Type !== BaseItemKind.MusicArtist) {
            playMediaItem(item, { startPositionTicks: item.UserData?.PlaybackPositionTicks || undefined });
        } else {
            navigate(item.Type === BaseItemKind.MusicArtist ? `/music?artistId=${item.Id}` : `/details?id=${item.Id}`);
        }
    };

    const move = (to: number) => {
        const next = Math.max(0, Math.min(rows.length - 1, to));
        setCurrent(next);
        listRef.current?.querySelectorAll('.khylo-palette__row')[next]?.scrollIntoView({ block: 'nearest' });
    };

    const onKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'ArrowDown') move(current + 1);
        else if (e.key === 'ArrowUp') move(current - 1);
        else if (e.key === 'Enter' && e.target === inputRef.current) activate(rows[current], e.ctrlKey || e.metaKey);
        else if (e.key === 'Escape') onClose();
        else return;
        e.preventDefault();
        e.stopPropagation();
    };

    const imageUrl = (item: BaseItemDto) => {
        const base = api?.basePath;
        if (item.ImageTags?.Primary) return `${base}/Items/${item.Id}/Images/Primary?maxWidth=180&tag=${item.ImageTags.Primary}`;
        // A song has no picture of its own: its album's. An episode without one shows its show's.
        if (item.AlbumId && item.AlbumPrimaryImageTag) return `${base}/Items/${item.AlbumId}/Images/Primary?maxWidth=180&tag=${item.AlbumPrimaryImageTag}`;
        if (item.SeriesId && item.SeriesPrimaryImageTag) return `${base}/Items/${item.SeriesId}/Images/Primary?maxWidth=180&tag=${item.SeriesPrimaryImageTag}`;
        return null;
    };

    const picture = (item: BaseItemDto) => {
        const url = imageUrl(item);
        return (
            <span
                className={classNames('khylo-palette__art', {
                    'khylo-palette__art--wide': item.Type === BaseItemKind.Episode,
                    'khylo-palette__art--square': SQUARE_KINDS.has(item.Type),
                    'khylo-palette__art--round': item.Type === BaseItemKind.MusicArtist
                })}
            >
                {url ? <img src={url} alt='' loading='lazy' /> : <MovieCreationOutlined />}
            </span>
        );
    };

    return createPortal(
        <div className='khylo-palette-scrim' onMouseDown={e => e.target === e.currentTarget && onClose()}>
            <div className='khylo-palette' role='dialog' aria-modal='true' aria-label='Search or go anywhere' onKeyDown={onKeyDown}>
                <div className='khylo-palette__bar'>
                    <SearchIcon />
                    <input
                        ref={inputRef}
                        value={query}
                        onChange={e => {
                            setQuery(e.target.value);
                            setCurrent(0);
                        }}
                        placeholder='Search movies, shows and music, or go to…'
                        aria-label='Search or go anywhere'
                        autoComplete='off'
                        spellCheck={false}
                    />
                    {isSearching && <span className='khylo-spinner' role='status' aria-label='Searching' />}
                    <button type='button' className='khylo-palette__esc' onClick={onClose} aria-label='Close'>
                        <kbd>Esc</kbd>
                        <CloseIcon />
                    </button>
                </div>

                <div className='khylo-palette__list' ref={listRef}>
                    {!term && recent.length > 0 && (
                        <div className='khylo-palette__recent'>
                            <div className='khylo-palette__heading'>
                                Recent searches
                                <button
                                    type='button'
                                    onClick={() => {
                                        setRecent([]);
                                        localStorage.removeItem(RECENT_SEARCHES_KEY);
                                    }}
                                >
                                    Clear
                                </button>
                            </div>
                            <div className='khylo-palette__chips'>
                                {recent.map(word => (
                                    <button
                                        key={word}
                                        type='button'
                                        onClick={() => {
                                            setQuery(word);
                                            inputRef.current?.focus();
                                        }}
                                    >
                                        <HistoryIcon />{word}
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}

                    {term && !isSearching && results.length === 0 && (
                        <p className='khylo-palette__none'>{`Nothing in your libraries matches “${term}”.`}</p>
                    )}

                    {rows.map((row, i) => (
                        <React.Fragment key={row.id}>
                            {row.group !== rows[i - 1]?.group && <div className='khylo-palette__heading'>{row.group}</div>}
                            <button
                                type='button'
                                tabIndex={-1}
                                className={classNames('khylo-palette__row', {
                                    'khylo-palette__row--title': row.item,
                                    'khylo-palette__row--current': i === current
                                })}
                                onMouseMove={() => i !== current && setCurrent(i)}
                                onClick={e => activate(row, e.ctrlKey || e.metaKey)}
                            >
                                {row.item ? picture(row.item) : <span className='khylo-palette__icon'>{row.command!.icon}</span>}
                                <span className='khylo-palette__text'>
                                    <span>{row.item?.Type === BaseItemKind.Episode ? `${row.item.SeriesName ?? ''} · ${row.item.Name}` : row.item?.Name ?? row.command!.label}</span>
                                    {row.item && <small>{describe(row.item)}</small>}
                                </span>
                                {row.command?.hint && <span className='khylo-palette__hint'>{row.command.hint}</span>}
                                {row.command?.keys && <kbd>{row.command.keys}</kbd>}
                            </button>
                        </React.Fragment>
                    ))}
                </div>

                <div className='khylo-palette__foot' aria-hidden='true'>
                    <span>↑ ↓ choose</span><span>Enter open</span><span>Ctrl+Enter play</span><span>Esc close</span>
                </div>
            </div>
        </div>,
        document.body
    );
};
