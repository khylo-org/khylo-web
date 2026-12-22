import React, { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type FC, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';

import CheckIcon from '@mui/icons-material/Check';
import ShuffleIcon from '@mui/icons-material/Shuffle';
import SwapVertIcon from '@mui/icons-material/SwapVert';

import type { BaseItemDto } from '@khylo/sdk/lib/generated-client/models/base-item-dto';
import { BaseItemKind } from '@khylo/sdk/lib/generated-client/models/base-item-kind';
import { ItemFields } from '@khylo/sdk/lib/generated-client/models/item-fields';
import { ItemFilter } from '@khylo/sdk/lib/generated-client/models/item-filter';
import { ItemSortBy } from '@khylo/sdk/lib/generated-client/models/item-sort-by';
import { SortOrder } from '@khylo/sdk/lib/generated-client/models/sort-order';
import { getArtistApi } from '@khylo/sdk/lib/utils/api/artist-api';
import { getLibraryApi } from '@khylo/sdk/lib/utils/api/library-api';

import { useApi } from 'hooks/useApi';
import { KmxArtistPage } from './KmxArtistPage';
import { KmxTrackTable } from './KmxTrackTable';
import { DecadeTile, FeaturedBanner, GenreTile, MusicCard, MusicShelf, NewPlaylistCard, QuickTile } from './MusicCards';
import { MusicChip, MusicIconButton, MusicPlayButton, MusicWash, hueOf } from './MusicKit';
import { openMusicMenu } from './MusicMenu';
import { MusicActions, MusicEmpty, MusicHeader, MusicPage, MusicSection } from './MusicPage';
import { musicArtUrl } from './musicArt';
import { useStickyMusicTitle } from './musicBarTitle';
import { albumPath, albumSubtitle, artistPath, newSeed, seededOrder, useMusicGo } from './musicNav';
import { isPlayingFrom, musicControls, playMusic, useMusicStatus, type MusicPlayerState } from './musicPlayer';
import { openPlaylistDialog } from './musicUi';
import { PLAYLISTS_QUERY_KEY, fetchAudioPlaylists } from './playlistApi';
import { songCountLabel } from './playlistRules';
import { useFavorites, type Favorites } from './useFavorites';
import './MusicPages.scss';

export interface KhyloMusicViewProps {
    parentId?: string | null;
}

export type MusicTab = 'listen-now' | 'artists' | 'albums' | 'songs' | 'genres' | 'playlists';

const TABS: { id: MusicTab; label: string }[] = [
    { id: 'listen-now', label: 'Listen Now' },
    { id: 'artists', label: 'Artists' },
    { id: 'albums', label: 'Albums' },
    { id: 'songs', label: 'Songs' },
    { id: 'genres', label: 'Genres' },
    { id: 'playlists', label: 'Playlists' }
];
const isTab = (value: string | null): value is MusicTab => TABS.some(tab => tab.id === value);

// The last tab is remembered, also after opening an album and coming back
const TAB_KEY = 'khylo_music_tab';
const readStoredTab = (): MusicTab | null => {
    try {
        const stored = sessionStorage.getItem(TAB_KEY);
        return isTab(stored) ? stored : null;
    } catch {
        return null;
    }
};
const storeTab = (tab: MusicTab) => {
    try {
        sessionStorage.setItem(TAB_KEY, tab);
    } catch {
        // Storage unavailable (private mode): the tab is not remembered
    }
};

const MUSIC_ITEM_FIELDS = [
    ItemFields.PrimaryImageAspectRatio,
    ItemFields.Genres,
    ItemFields.CumulativeRunTimeTicks,
    ItemFields.ChildCount,
    ItemFields.DateCreated
];

const greeting = (): string => {
    const hour = new Date().getHours();
    if (hour < 5) return 'Good night';
    if (hour < 12) return 'Good morning';
    if (hour < 18) return 'Good afternoon';
    return 'Good evening';
};

const genreMatches = (g?: string | null, target?: string | null) => {
    if (!g || !target) return false;
    const a = g.toLowerCase().trim();
    const b = target.toLowerCase().trim();
    return a === b;
};

const decadeOf = (year?: number | null) => (year && year > 1000 ? `${Math.floor(year / 10) * 10}s` : null);
const inDecade = (year: number | null | undefined, decade: string) => decadeOf(year) === decade;

const addedTime = (item: BaseItemDto) => (item.DateCreated ? new Date(item.DateCreated).getTime() : 0);

type AlbumSort = 'recent' | 'release' | 'title' | 'artist';
type ArtistSort = 'name' | 'recent';
const ALBUM_SORTS: { id: AlbumSort; label: string }[] = [
    { id: 'recent', label: 'Recently added' },
    { id: 'release', label: 'Release year' },
    { id: 'title', label: 'Title' },
    { id: 'artist', label: 'Artist' }
];
const ARTIST_SORTS: { id: ArtistSort; label: string }[] = [
    { id: 'name', label: 'Name' },
    { id: 'recent', label: 'Recently added' }
];

/** The Sort chip and its small menu. */
function SortChip<T extends string>({ value, options, onChange }: { value: T; options: { id: T; label: string }[]; onChange: (value: T) => void }) {
    const [ open, setOpen ] = useState(false);
    const ref = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!open) return undefined;
        const onDown = (e: MouseEvent) => {
            if (!ref.current?.contains(e.target as Node)) setOpen(false);
        };
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setOpen(false);
        };
        document.addEventListener('mousedown', onDown);
        document.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('mousedown', onDown);
            document.removeEventListener('keydown', onKey);
        };
    }, [ open ]);

    const current = options.find(o => o.id === value);
    return (
        <div className='mk-sort' ref={ref}>
            <MusicChip icon={<SwapVertIcon />} onClick={() => setOpen(v => !v)} title='Sort'>
                {current?.label ?? 'Sort'}
            </MusicChip>
            {open && (
                <div className='mk-menu mk-sort__menu' role='menu'>
                    {options.map(option => (
                        <button
                            key={option.id}
                            type='button'
                            role='menuitemradio'
                            aria-checked={option.id === value}
                            className='mk-menu__item mk-sort__item'
                            onClick={() => {
                                onChange(option.id);
                                setOpen(false);
                            }}
                        >
                            <span>{option.label}</span>
                            {option.id === value && <CheckIcon />}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}

/** The width of an element, kept up to date (a callback ref, so it also works when the element appears later). */
function useWidth<T extends HTMLElement>(): [ (el: T | null) => void, number ] {
    const [ el, setEl ] = useState<T | null>(null);
    const [ width, setWidth ] = useState(0);
    useLayoutEffect(() => {
        if (!el) return undefined;
        setWidth(el.clientWidth);
        const observer = new ResizeObserver(() => setWidth(el.clientWidth));
        observer.observe(el);
        return () => observer.disconnect();
    }, [ el ]);
    return [ setEl, width ];
}

type GroupKind = 'Genre' | 'Decade';

/** Every song of a genre or a decade, asked of the server (the Songs tab only holds the first 500). */
async function fetchGroupSongs(api: NonNullable<ReturnType<typeof useApi>['api']>, userId: string | undefined, parentId: string | null | undefined, kind: GroupKind, name: string): Promise<BaseItemDto[]> {
    const start = Number.parseInt(name, 10);
    const result = await getLibraryApi(api).getItems({
        userId,
        parentId: parentId || undefined,
        includeItemTypes: [ BaseItemKind.Audio ],
        recursive: true,
        genres: kind === 'Genre' ? [ name ] : undefined,
        years: kind === 'Decade' && Number.isFinite(start) ? Array.from({ length: 10 }, (_, i) => start + i) : undefined,
        fields: MUSIC_ITEM_FIELDS,
        sortBy: [ ItemSortBy.AlbumArtist, ItemSortBy.Album, ItemSortBy.ParentIndexNumber, ItemSortBy.IndexNumber ],
        limit: 1000
    });
    return result.data.Items ?? [];
}

/** Plays (or shuffles) a genre or a decade from a menu, fetching its songs first. */
async function playGroup(api: ReturnType<typeof useApi>['api'], userId: string | undefined, parentId: string | null | undefined, kind: GroupKind, name: string, shuffle: boolean) {
    if (!api) return;
    const list = await fetchGroupSongs(api, userId, parentId, kind, name);
    if (list.length === 0) return;
    const start = shuffle ? list[Math.floor(Math.random() * list.length)] : list[0];
    playMusic(start, { items: list, shuffle }, { name, id: `${kind.toLowerCase()}:${name}` });
}

// The quick tile the mouse is on: only the wash listens, so hovering does not redraw every shelf
let washTarget: BaseItemDto | null = null;
const washListeners = new Set<() => void>();
const setWashTarget = (item: BaseItemDto | null) => {
    if (item === washTarget) return;
    washTarget = item;
    washListeners.forEach(listener => {
        listener();
    });
};
const subscribeWash = (listener: () => void) => {
    washListeners.add(listener);
    return () => {
        washListeners.delete(listener);
    };
};
const getWashTarget = () => washTarget;

/** Listen Now's wash: the colours of the quick tile the mouse is on, else the first one. */
const ListenWash: FC<{ fallback: BaseItemDto | null }> = ({ fallback }) => {
    const { api } = useApi();
    const hovered = useSyncExternalStore(subscribeWash, getWashTarget, getWashTarget);
    useEffect(() => () => setWashTarget(null), []);
    const item = hovered ?? fallback;
    return <MusicWash variant='listen' src={item ? musicArtUrl(api, item, 64) : null} name={item?.Name ?? 'Music'} />;
};

interface CardHelpers {
    api: ReturnType<typeof useApi>['api'];
    player: MusicPlayerState;
    go: (path: string) => void;
}

const albumCard = ({ api, player, go }: CardHelpers, album: BaseItemDto, subtitle = albumSubtitle(album)) => {
    const playing = isPlayingFrom(player, album);
    return (
        <MusicCard
            key={album.Id}
            title={album.Name ?? ''}
            subtitle={subtitle}
            src={musicArtUrl(api, album, 400)}
            onOpen={() => go(albumPath(album.Id))}
            onPlay={() => (playing ? musicControls.togglePlay() : playMusic(album))}
            playing={playing && !player.isPaused}
            onMenu={e => openMusicMenu(e, { item: album })}
        />
    );
};

const artistCard = ({ api, player, go }: CardHelpers, artist: BaseItemDto) => {
    const playing = isPlayingFrom(player, artist);
    return (
        <MusicCard
            key={artist.Id}
            artist
            title={artist.Name ?? ''}
            subtitle='Artist'
            src={musicArtUrl(api, artist, 300)}
            onOpen={() => go(artistPath(artist.Id))}
            onPlay={() => (playing ? musicControls.togglePlay() : playMusic(artist))}
            playing={playing && !player.isPaused}
            onMenu={e => openMusicMenu(e, { item: artist })}
        />
    );
};

const playlistCard = ({ api, player, go }: CardHelpers, playlist: BaseItemDto) => {
    const playing = isPlayingFrom(player, playlist);
    return (
        <MusicCard
            key={playlist.Id}
            title={playlist.Name ?? ''}
            subtitle={songCountLabel(playlist.ChildCount ?? 0)}
            src={musicArtUrl(api, playlist, 400)}
            onOpen={() => go(albumPath(playlist.Id))}
            onPlay={() => (playing ? musicControls.togglePlay() : playMusic(playlist))}
            playing={playing && !player.isPaused}
            onMenu={e => openMusicMenu(e, { item: playlist })}
        />
    );
};

/** A genre or a decade as its own page: a coloured header, a play button, then its albums and songs. */
const GroupPage: FC<{
    kind: GroupKind;
    name: string;
    albums: BaseItemDto[];
    parentId?: string | null;
    helpers: CardHelpers;
    favorites: Favorites;
}> = ({ kind, name, albums, parentId, helpers, favorites }) => {
    const { player, api } = helpers;
    const { user } = useApi();
    const { data } = useQuery({
        queryKey: [ 'KhyloMusicGroupSongs', kind, name, parentId, user?.Id ],
        queryFn: () => fetchGroupSongs(api!, user?.Id, parentId, kind, name),
        enabled: Boolean(api)
    });
    const songs = useMemo(() => data ?? [], [ data ]);
    const key = `${kind.toLowerCase()}:${name}`;
    const playingThis = isPlayingFrom(player, null, key);
    const from = { name, id: key };
    const shownSongs = songs.slice(0, 100);
    const play = (shuffle = false) => {
        if (songs.length === 0) return;
        const start = shuffle ? songs[Math.floor(Math.random() * songs.length)] : songs[0];
        playMusic(start, { items: songs, shuffle }, from);
    };
    const playOrPause = () => (playingThis ? musicControls.togglePlay() : play());
    useStickyMusicTitle(name, playingThis && !player.isPaused, playOrPause);

    useEffect(() => {
        window.scrollTo({ top: 0 });
    }, [ name ]);

    return (
        <MusicPage>
            <MusicHeader
                noCover
                label={kind}
                title={name}
                hue={hueOf(name)}
                meta={(
                    <>
                        <span>{albums.length} {albums.length === 1 ? 'album' : 'albums'}</span>
                        <span className='mk-dot'>{songCountLabel(songs.length)}</span>
                    </>
                )}
            />
            <MusicActions>
                <MusicPlayButton size={58} label={`Play ${name}`} playing={playingThis && !player.isPaused} buffering={playingThis && player.isBuffering} disabled={songs.length === 0} onClick={playOrPause} />
                <MusicIconButton size={42} glyph={24} label='Shuffle' disabled={songs.length === 0} onClick={() => play(true)}>
                    <ShuffleIcon />
                </MusicIconButton>
            </MusicActions>

            {albums.length > 0 && (
                <MusicSection title='Albums'>
                    <div className='mk-wall' role='list'>{albums.map(album => albumCard(helpers, album))}</div>
                </MusicSection>
            )}
            {shownSongs.length > 0 && (
                <MusicSection title='Songs'>
                    <KmxTrackTable
                        tracks={shownSongs}
                        header
                        from={name}
                        columns={{ art: true, album: true, plays: true }}
                        favorites={favorites}
                        onPlay={(_track, index) => playMusic(shownSongs[index], { items: shownSongs, startIndex: index }, from)}
                    />
                </MusicSection>
            )}
            {albums.length === 0 && songs.length === 0 && <MusicEmpty>Nothing here yet.</MusicEmpty>}
        </MusicPage>
    );
};

/** The Music page: Listen Now and the library tabs. An artist, a genre or a decade opens in its place. */
export const KhyloMusicView: FC<KhyloMusicViewProps> = ({ parentId }) => {
    const [ searchParams ] = useSearchParams();
    const artistId = searchParams.get('artistId');
    if (artistId) return <KmxArtistPage artistId={artistId} />;
    return <MusicLibrary parentId={parentId} />;
};

const MusicLibrary: FC<KhyloMusicViewProps> = ({ parentId }) => {
    const { api, user } = useApi();
    const userId = user?.Id;
    const go = useMusicGo();
    const [ searchParams, setSearchParams ] = useSearchParams();
    const favorites = useFavorites();
    const player = useMusicStatus();
    const helpers: CardHelpers = { api, player, go };

    const urlTab = searchParams.get('tab');
    const tab: MusicTab = isTab(urlTab) ? urlTab : (readStoredTab() ?? 'listen-now');
    const genre = searchParams.get('genre');
    const decade = searchParams.get('decade');

    // The random shelves are drawn once per visit, so a quiet refresh never reshuffles them under the mouse
    const seed = useRef(newSeed()).current;
    const [ albumSort, setAlbumSort ] = useState<AlbumSort>('recent');
    const [ artistSort, setArtistSort ] = useState<ArtistSort>('name');
    const [ albumFavs, setAlbumFavs ] = useState(false);
    const [ artistFavs, setArtistFavs ] = useState(false);

    useEffect(() => {
        storeTab(tab);
    }, [ tab ]);

    const setTab = (next: MusicTab) => {
        storeTab(next);
        setSearchParams(prev => {
            const params = new URLSearchParams(prev);
            params.set('tab', next);
            params.delete('genre');
            params.delete('decade');
            params.delete('artistId');
            return params;
        });
        window.scrollTo({ top: 0 });
    };
    const openGroup = (kind: 'genre' | 'decade', name: string) => {
        setSearchParams(prev => {
            const params = new URLSearchParams(prev);
            params.delete('genre');
            params.delete('decade');
            params.set(kind, name);
            return params;
        });
    };

    const { data: allAlbums } = useQuery({
        queryKey: [ 'KhyloMusicAlbums', parentId, userId ],
        queryFn: async () => (await getLibraryApi(api!).getItems({
            userId,
            parentId: parentId || undefined,
            includeItemTypes: [ BaseItemKind.MusicAlbum ],
            recursive: true,
            fields: MUSIC_ITEM_FIELDS,
            sortBy: [ ItemSortBy.SortName ]
        })).data.Items ?? [],
        enabled: Boolean(api)
    });

    const { data: allArtists } = useQuery({
        queryKey: [ 'KhyloMusicArtists', parentId, userId ],
        queryFn: async () => {
            const fields = [ ItemFields.PrimaryImageAspectRatio, ItemFields.Genres, ItemFields.DateCreated ];
            try {
                return (await getArtistApi(api!).getAlbumArtists({ userId, parentId: parentId || undefined, fields, sortBy: [ ItemSortBy.SortName ] })).data.Items ?? [];
            } catch {
                return (await getLibraryApi(api!).getItems({
                    userId,
                    parentId: parentId || undefined,
                    includeItemTypes: [ BaseItemKind.MusicArtist ],
                    recursive: true,
                    fields,
                    sortBy: [ ItemSortBy.SortName ]
                })).data.Items ?? [];
            }
        },
        enabled: Boolean(api)
    });

    const { data: allSongs } = useQuery({
        queryKey: [ 'KhyloMusicSongs', parentId, userId ],
        queryFn: async () => (await getLibraryApi(api!).getItems({
            userId,
            parentId: parentId || undefined,
            includeItemTypes: [ BaseItemKind.Audio ],
            recursive: true,
            fields: MUSIC_ITEM_FIELDS,
            sortBy: [ ItemSortBy.SortName ],
            limit: 500
        })).data.Items ?? [],
        enabled: Boolean(api)
    });

    // What was played lately, newest first (songs, turned into their albums below)
    const { data: recentSongs } = useQuery({
        queryKey: [ 'KhyloMusicRecentlyPlayed', parentId, userId ],
        queryFn: async () => (await getLibraryApi(api!).getItems({
            userId,
            parentId: parentId || undefined,
            includeItemTypes: [ BaseItemKind.Audio ],
            recursive: true,
            filters: [ ItemFilter.IsPlayed ],
            sortBy: [ ItemSortBy.DatePlayed ],
            sortOrder: [ SortOrder.Descending ],
            fields: [ ItemFields.PrimaryImageAspectRatio ],
            limit: 80
        })).data.Items ?? [],
        enabled: Boolean(api)
    });

    const { data: playlists } = useQuery({
        queryKey: [ PLAYLISTS_QUERY_KEY, userId ],
        queryFn: () => (api ? fetchAudioPlaylists(api, userId) : Promise.resolve([])),
        enabled: Boolean(api)
    });

    const albums = useMemo(() => allAlbums ?? [], [ allAlbums ]);
    const artists = useMemo(() => allArtists ?? [], [ allArtists ]);
    const songs = useMemo(() => allSongs ?? [], [ allSongs ]);
    const lists = useMemo(() => playlists ?? [], [ playlists ]);
    const loaded = Boolean(allAlbums && allArtists && allSongs);

    const recentlyPlayed = useMemo(() => {
        const byId = new Map(albums.map(a => [ a.Id, a ]));
        const seen = new Set<string>();
        const out: BaseItemDto[] = [];
        for (const song of recentSongs ?? []) {
            const album = song.AlbumId ? byId.get(song.AlbumId) : undefined;
            if (album?.Id && !seen.has(album.Id)) {
                seen.add(album.Id);
                out.push(album);
            }
        }
        return out.slice(0, 16);
    }, [ recentSongs, albums ]);

    const recentlyAdded = useMemo(() => [ ...albums ].sort((a, b) => addedTime(b) - addedTime(a)).slice(0, 16), [ albums ]);

    // Genres and decades, with how many albums each has and a cover for its tile
    const genres = useMemo(() => {
        const map = new Map<string, { name: string; albums: BaseItemDto[] }>();
        for (const album of albums) {
            album.Genres?.forEach(g => {
                const name = g.trim();
                if (!name) return;
                const key = name.toLowerCase();
                const entry = map.get(key) ?? { name, albums: [] };
                entry.albums.push(album);
                map.set(key, entry);
            });
        }
        return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
    }, [ albums ]);
    const decades = useMemo(() => {
        const set = new Set<string>();
        albums.forEach(a => {
            const d = decadeOf(a.ProductionYear);
            if (d) set.add(d);
        });
        return Array.from(set).sort().reverse();
    }, [ albums ]);

    // Listen Now's quick tiles: what was played lately, then playlists, then what was added
    const [ quickRef, quickWidth ] = useWidth<HTMLDivElement>();
    const quickCols = Math.max(2, Math.min(4, Math.floor((quickWidth + 12) / 290) || 2));
    const quickTiles = useMemo(() => {
        const seen = new Set<string>();
        const out: BaseItemDto[] = [];
        for (const item of [ ...recentlyPlayed, ...lists, ...recentlyAdded ]) {
            if (item.Id && !seen.has(item.Id)) {
                seen.add(item.Id);
                out.push(item);
            }
            if (out.length >= 8) break;
        }
        const full = out.length >= quickCols ? out.length - (out.length % quickCols) : out.length;
        return out.slice(0, full);
    }, [ recentlyPlayed, lists, recentlyAdded, quickCols ]);

    const featured = useMemo(() => {
        const withPhoto = artists.filter(a => a.ImageTags?.Primary);
        return seededOrder(withPhoto.length ? withPhoto : artists, seed)[0] ?? null;
    }, [ artists, seed ]);
    const exploreArtists = useMemo(() => seededOrder(artists, seed + 1).slice(0, 16), [ artists, seed ]);
    const discoverAlbums = useMemo(() => seededOrder(albums, seed + 2).slice(0, 16), [ albums, seed ]);
    const genreShelves = useMemo(() => seededOrder(genres.filter(g => g.albums.length >= 3).map(g => ({ ...g, Id: g.name, Name: g.name })), seed + 3).slice(0, 3), [ genres, seed ]);

    const sortedAlbums = useMemo(() => {
        const pool = albumFavs ? albums.filter(a => favorites.isFavorite(a)) : [ ...albums ];
        if (albumSort === 'title') pool.sort((a, b) => (a.SortName || a.Name || '').localeCompare(b.SortName || b.Name || ''));
        else if (albumSort === 'artist') pool.sort((a, b) => (a.AlbumArtist || a.Artists?.[0] || '').localeCompare(b.AlbumArtist || b.Artists?.[0] || ''));
        else if (albumSort === 'release') pool.sort((a, b) => (b.ProductionYear || 0) - (a.ProductionYear || 0));
        else pool.sort((a, b) => addedTime(b) - addedTime(a));
        return pool;
    }, [ albums, albumSort, albumFavs, favorites ]);

    const sortedArtists = useMemo(() => {
        const pool = artistFavs ? artists.filter(a => favorites.isFavorite(a)) : [ ...artists ];
        if (artistSort === 'recent') pool.sort((a, b) => addedTime(b) - addedTime(a));
        return pool;
    }, [ artists, artistSort, artistFavs, favorites ]);

    const shuffleAll = () => {
        if (songs.length === 0) return;
        playMusic(songs[Math.floor(Math.random() * songs.length)], { items: songs, shuffle: true }, { name: 'Your library', id: 'library' });
    };

    // A genre or a decade opens as its own page
    if (genre || decade) {
        const name = (genre ?? decade)!;
        const groupAlbums = genre
            ? albums.filter(a => a.Genres?.some(g => genreMatches(g, genre)))
            : albums.filter(a => inDecade(a.ProductionYear, name));
        return <GroupPage kind={genre ? 'Genre' : 'Decade'} name={name} albums={groupAlbums} parentId={parentId} helpers={helpers} favorites={favorites} />;
    }

    const emptyLibrary = loaded && albums.length === 0 && songs.length === 0;

    let body: ReactNode;
    if (emptyLibrary && tab !== 'playlists') {
        body = <MusicEmpty>Your music will show up here once it's been added to the library.</MusicEmpty>;
    } else if (tab === 'listen-now') {
        body = (
            <>
                <h1 className='mk-greeting'>{greeting()}</h1>
                <div className='mk-quicks' ref={quickRef} style={{ '--mk-quick-cols': quickCols } as React.CSSProperties}>
                    {quickTiles.map(item => {
                        const playing = isPlayingFrom(player, item);
                        return (
                            <QuickTile
                                key={item.Id}
                                title={item.Name ?? ''}
                                src={musicArtUrl(api, item, 132)}
                                onOpen={() => go(albumPath(item.Id))}
                                onPlay={() => (playing ? musicControls.togglePlay() : playMusic(item))}
                                onHover={() => setWashTarget(item)}
                                playing={playing && !player.isPaused}
                                onMenu={e => openMusicMenu(e, { item })}
                            />
                        );
                    })}
                </div>

                {featured && (
                    <FeaturedBanner
                        name={featured.Name ?? ''}
                        genres={featured.Genres?.slice(0, 3).join(', ')}
                        photo={musicArtUrl(api, featured, 320)}
                        washSrc={musicArtUrl(api, featured, 64)}
                        playing={isPlayingFrom(player, featured) && !player.isPaused}
                        onPlay={() => playMusic(featured)}
                        onShuffle={() => playMusic(featured, { shuffle: true })}
                        onView={() => go(artistPath(featured.Id))}
                    />
                )}

                {recentlyPlayed.length > 0 && (
                    <MusicShelf title='Recently played'>{recentlyPlayed.map(album => albumCard(helpers, album))}</MusicShelf>
                )}
                {lists.length > 0 && (
                    <MusicShelf title='Your playlists' onShowAll={() => setTab('playlists')}>{lists.map(p => playlistCard(helpers, p))}</MusicShelf>
                )}
                {recentlyAdded.length > 0 && (
                    <MusicShelf title='Recently added' onShowAll={() => setTab('albums')}>{recentlyAdded.map(album => albumCard(helpers, album))}</MusicShelf>
                )}
                {exploreArtists.length > 0 && (
                    <MusicShelf title='Artists to explore' onShowAll={() => setTab('artists')}>{exploreArtists.map(artist => artistCard(helpers, artist))}</MusicShelf>
                )}
                {genreShelves.map(g => (
                    <MusicShelf key={g.name} title={g.name} onShowAll={() => openGroup('genre', g.name)}>
                        {seededOrder(g.albums, seed).slice(0, 16).map(album => albumCard(helpers, album))}
                    </MusicShelf>
                ))}
                {discoverAlbums.length > 0 && (
                    <MusicShelf title='Discover albums' onShowAll={() => setTab('albums')}>{discoverAlbums.map(album => albumCard(helpers, album))}</MusicShelf>
                )}
            </>
        );
    } else if (tab === 'albums') {
        body = (
            <>
                <div className='mk-filters'>
                    <MusicChip selected={!albumFavs} onClick={() => setAlbumFavs(false)}>All</MusicChip>
                    <MusicChip selected={albumFavs} onClick={() => setAlbumFavs(true)}>Favorites</MusicChip>
                    <span className='mk-filters__count'>{sortedAlbums.length} {sortedAlbums.length === 1 ? 'album' : 'albums'}</span>
                    <span className='mk-filters__gap' />
                    <SortChip value={albumSort} options={ALBUM_SORTS} onChange={setAlbumSort} />
                    <MusicChip main icon={<ShuffleIcon />} disabled={songs.length === 0} onClick={shuffleAll}>Shuffle all</MusicChip>
                </div>
                {sortedAlbums.length > 0 ? (
                    <div className='mk-wall' role='list'>{sortedAlbums.map(album => albumCard(helpers, album))}</div>
                ) : <MusicEmpty>{albumFavs ? 'No favorite albums yet. Tap the heart on an album to add it here.' : 'No albums yet.'}</MusicEmpty>}
            </>
        );
    } else if (tab === 'artists') {
        body = (
            <>
                <div className='mk-filters'>
                    <MusicChip selected={!artistFavs} onClick={() => setArtistFavs(false)}>All</MusicChip>
                    <MusicChip selected={artistFavs} onClick={() => setArtistFavs(true)}>Favorites</MusicChip>
                    <span className='mk-filters__count'>{sortedArtists.length} {sortedArtists.length === 1 ? 'artist' : 'artists'}</span>
                    <span className='mk-filters__gap' />
                    <SortChip value={artistSort} options={ARTIST_SORTS} onChange={setArtistSort} />
                </div>
                {sortedArtists.length > 0 ? (
                    <div className='mk-wall' role='list'>{sortedArtists.map(artist => artistCard(helpers, artist))}</div>
                ) : <MusicEmpty>{artistFavs ? 'No favorite artists yet.' : 'No artists yet.'}</MusicEmpty>}
            </>
        );
    } else if (tab === 'songs') {
        body = songs.length > 0 ? (
            <>
                <div className='mk-filters'>
                    <span className='mk-filters__count'>{songCountLabel(songs.length)}</span>
                    <span className='mk-filters__gap' />
                    <MusicChip main icon={<ShuffleIcon />} onClick={shuffleAll}>Shuffle all</MusicChip>
                </div>
                <KmxTrackTable
                    tracks={songs}
                    header
                    from='Songs'
                    columns={{ art: true, album: true, plays: true }}
                    favorites={favorites}
                    onPlay={(_track, index) => playMusic(songs[index], { items: songs, startIndex: index }, { name: 'Songs', id: 'songs' })}
                />
            </>
        ) : <MusicEmpty>No songs yet.</MusicEmpty>;
    } else if (tab === 'genres') {
        body = (
            <>
                <MusicSection title='Genres' className='mk-section--first'>
                    {genres.length > 0 ? (
                        <div className='mk-genres'>
                            {genres.map(g => {
                                const cover = g.albums.find(a => a.ImageTags?.Primary) ?? g.albums[0];
                                return (
                                    <GenreTile
                                        key={g.name}
                                        name={g.name}
                                        count={`${g.albums.length} ${g.albums.length === 1 ? 'album' : 'albums'}`}
                                        src={cover?.ImageTags?.Primary ? musicArtUrl(api, cover, 200) : null}
                                        onOpen={() => openGroup('genre', g.name)}
                                        onMenu={e => openMusicMenu(e, {
                                            title: g.name,
                                            from: g.name,
                                            play: () => void playGroup(api, userId, parentId, 'Genre', g.name, false),
                                            shuffle: () => void playGroup(api, userId, parentId, 'Genre', g.name, true)
                                        })}
                                    />
                                );
                            })}
                        </div>
                    ) : <MusicEmpty>No genres yet. They come from the tags in your music files.</MusicEmpty>}
                </MusicSection>
                {decades.length > 0 && (
                    <MusicSection title='Decades'>
                        <div className='mk-genres'>
                            {decades.map(d => (
                                <DecadeTile
                                    key={d}
                                    name={d}
                                    onOpen={() => openGroup('decade', d)}
                                    onMenu={e => openMusicMenu(e, {
                                        title: d,
                                        from: d,
                                        play: () => void playGroup(api, userId, parentId, 'Decade', d, false),
                                        shuffle: () => void playGroup(api, userId, parentId, 'Decade', d, true)
                                    })}
                                />
                            ))}
                        </div>
                    </MusicSection>
                )}
            </>
        );
    } else {
        body = (
            <div className='mk-wall' role='list'>
                <NewPlaylistCard onClick={() => openPlaylistDialog()} />
                {lists.map(p => playlistCard(helpers, p))}
            </div>
        );
    }

    return (
        <MusicPage busy={!loaded} className='mk-library'>
            <ListenWash fallback={quickTiles[0] ?? featured ?? null} />
            <div className='mk-tabs' role='tablist' aria-label='Music'>
                {TABS.map(t => (
                    <MusicChip key={t.id} role='tab' selected={tab === t.id} onClick={() => setTab(t.id)}>{t.label}</MusicChip>
                ))}
            </div>
            <div className='mk-tabpanel' key={tab} role='tabpanel'>
                {body}
            </div>
        </MusicPage>
    );
};
