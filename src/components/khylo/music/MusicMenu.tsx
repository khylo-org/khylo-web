import React, { useCallback, useEffect, useLayoutEffect, useRef, useState, type FC, type MouseEvent as ReactMouseEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

import type { BaseItemDto } from '@khylo/sdk/lib/generated-client/models/base-item-dto';
import { BaseItemKind } from '@khylo/sdk/lib/generated-client/models/base-item-kind';
import { getLibraryApi } from '@khylo/sdk/lib/utils/api/library-api';

import { useApi } from 'hooks/useApi';
import { closeNowPlaying, openPlaylistPicker, showMusicToast } from './musicUi';
import { playInstantMix, playMusic, queueLast, queueNext, setPlayingFrom } from './musicPlayer';
import { useArtistRadio } from './useArtistRadio';
import { useFavorites } from './useFavorites';
import './MusicMenu.scss';

/**
 * The right-click menu for anything musical: only what fits the thing clicked (Play, Shuffle, Play next, Add to queue,
 * Add to playlist, Go to album / artist, Start radio, favourite...). One host for the whole app, opened from any card,
 * row or tile through `openMusicMenu`.
 */

export interface MusicMenuRequest {
    /** The song, album, artist or playlist. Leave out for a genre or decade (give `title`, `play` and `shuffle`). */
    item?: BaseItemDto;
    title?: string;
    /** Replaces the plain Play (a genre plays its songs, a list row plays from that row). */
    play?: () => void;
    shuffle?: () => void;
    /** A song inside one of your playlists. */
    onRemoveFromPlaylist?: () => void;
    /** Where the queue comes from, for Now Playing. */
    from?: string;
    /** The song playing now, from the player itself: it can't be played or played next again. */
    isPlayingNow?: boolean;
    /** At the pointer, or under a button. */
    x: number;
    y: number;
}

type Listener = (request: MusicMenuRequest | null) => void;
const listeners = new Set<Listener>();

/** Opens the menu at the pointer of a right-click, or under the "..." button that was pressed. */
export function openMusicMenu(event: ReactMouseEvent | MouseEvent, request: Omit<MusicMenuRequest, 'x' | 'y'>) {
    event.preventDefault();
    event.stopPropagation();
    let x = event.clientX;
    let y = event.clientY;
    // A keyboard press of "..." (no pointer position): under the button
    const target = event.currentTarget as Element | null;
    if ((!x && !y) || event.type === 'click') {
        const rect = target?.getBoundingClientRect?.();
        if (rect) {
            x = rect.left;
            y = rect.bottom + 6;
        }
    }
    listeners.forEach(listener => {
        listener({ ...request, x, y });
    });
}

export function closeMusicMenu() {
    listeners.forEach(listener => {
        listener(null);
    });
}

interface Entry {
    label: string;
    run: () => void;
}

const MENU_WIDTH = 248;

export const MusicMenuHost: FC = () => {
    const { api, user } = useApi();
    const navigate = useNavigate();
    const { pathname, search } = useLocation();
    const favorites = useFavorites();
    const radio = useArtistRadio();
    const [ request, setRequest ] = useState<MusicMenuRequest | null>(null);
    const [ position, setPosition ] = useState<{ left: number; top: number } | null>(null);
    const ref = useRef<HTMLDivElement>(null);
    // Focus goes back where it was when the menu closes
    const returnFocus = useRef<HTMLElement | null>(null);

    useEffect(() => {
        const listener: Listener = next => {
            if (next) returnFocus.current = document.activeElement as HTMLElement | null;
            setPosition(null);
            setRequest(next);
        };
        listeners.add(listener);
        return () => {
            listeners.delete(listener);
        };
    }, []);

    const close = useCallback(() => {
        setRequest(null);
        returnFocus.current?.focus?.();
    }, []);

    // A new page closes it
    useEffect(() => {
        setRequest(null);
    }, [ pathname, search ]);

    // Kept inside the window, flipped up or left when there is no room
    useLayoutEffect(() => {
        if (!request || !ref.current) return;
        const rect = ref.current.getBoundingClientRect();
        let left = request.x;
        let top = request.y;
        if (left + rect.width > window.innerWidth - 8) left = Math.max(8, window.innerWidth - rect.width - 8);
        if (top + rect.height > window.innerHeight - 8) top = Math.max(8, request.y - rect.height);
        setPosition({ left, top });
        ref.current.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true });
    }, [ request ]);

    useEffect(() => {
        if (!request) return undefined;
        const onDown = (e: MouseEvent) => {
            if (ref.current && !ref.current.contains(e.target as Node)) setRequest(null);
        };
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                close();
            }
        };
        const onScroll = () => setRequest(null);
        document.addEventListener('mousedown', onDown, true);
        document.addEventListener('keydown', onKey);
        window.addEventListener('scroll', onScroll, { passive: true });
        window.addEventListener('resize', onScroll);
        return () => {
            document.removeEventListener('mousedown', onDown, true);
            document.removeEventListener('keydown', onKey);
            window.removeEventListener('scroll', onScroll);
            window.removeEventListener('resize', onScroll);
        };
    }, [ request, close ]);

    if (!request) return null;

    const { item } = request;
    const type = item?.Type;
    const isSong = type === BaseItemKind.Audio;
    const isAlbum = type === BaseItemKind.MusicAlbum;
    const isArtist = type === BaseItemKind.MusicArtist;
    const isPlaylist = type === BaseItemKind.Playlist;
    const name = item?.Name ?? request.title ?? '';

    const songIdsOf = async (target: BaseItemDto): Promise<string[]> => {
        if (target.Type === BaseItemKind.Audio) return target.Id ? [ target.Id ] : [];
        if (!api || !target.Id) return [];
        const result = await getLibraryApi(api).getItems({
            userId: user?.Id,
            parentId: target.Id,
            includeItemTypes: [ BaseItemKind.Audio ],
            recursive: true
        });
        return (result.data.Items ?? []).map(song => song.Id).filter((id): id is string => Boolean(id));
    };

    const groups: Entry[][] = [];
    const play: Entry[] = [];
    // A row or a genre brings its own play (it knows the list it belongs to); anything else plays from itself
    if (!request.isPlayingNow) {
        play.push({
            label: 'Play',
            run: () => {
                if (request.play) {
                    request.play();
                } else if (item) {
                    playMusic(item, undefined, { name: isSong ? (request.from ?? item.Name) : item.Name, id: isSong ? null : item.Id });
                }
            }
        });
    }
    if (!isSong && (request.shuffle || item)) {
        play.push({
            label: 'Shuffle',
            run: () => {
                if (request.shuffle) request.shuffle();
                else if (item) playMusic(item, { shuffle: true });
            }
        });
    }
    if (item && !isArtist) {
        if (!request.isPlayingNow) play.push({ label: 'Play next', run: () => queueNext([ item ]) });
        play.push({ label: 'Add to queue', run: () => queueLast([ item ]) });
    }
    groups.push(play);

    const lists: Entry[] = [];
    if (item && (isSong || isAlbum)) {
        lists.push({
            label: 'Add to playlist…',
            run: () => {
                void songIdsOf(item).then(ids => {
                    if (ids.length) openPlaylistPicker(ids, { label: name });
                    else showMusicToast('There are no songs to add yet.', 'error');
                });
            }
        });
    }
    if (request.onRemoveFromPlaylist) lists.push({ label: 'Remove from this playlist', run: request.onRemoveFromPlaylist });
    if (lists.length) groups.push(lists);

    const go: Entry[] = [];
    const goTo = (path: string) => {
        closeNowPlaying();
        navigate(path);
    };
    if (isPlaylist && item?.Id) go.push({ label: 'Open', run: () => goTo(`/details?id=${item.Id}`) });
    if (isSong && item?.AlbumId) go.push({ label: 'Go to album', run: () => goTo(`/details?id=${item.AlbumId}`) });
    const artistRef = isSong ? (item?.ArtistItems?.[0] ?? item?.AlbumArtists?.[0]) : (isAlbum ? (item?.AlbumArtists?.[0] ?? item?.ArtistItems?.[0]) : undefined);
    if (artistRef?.Id) go.push({ label: 'Go to artist', run: () => goTo(`/music?artistId=${artistRef.Id}`) });
    if (item && (isSong || isAlbum || isPlaylist)) {
        go.push({
            label: 'Start radio',
            run: () => {
                setPlayingFrom(`${name} radio`);
                playInstantMix(item);
            }
        });
    }
    if (isArtist && item) go.push({ label: 'Artist radio', run: () => void radio.start(item) });
    if (item && (isSong || isAlbum || isArtist || isPlaylist)) {
        const fav = favorites.isFavorite(item);
        go.push({ label: fav ? 'Remove from favorites' : 'Add to favorites', run: () => void favorites.toggle(item) });
    }
    if (go.length) groups.push(go);

    const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
        e.preventDefault();
        const buttons = Array.from(ref.current?.querySelectorAll<HTMLButtonElement>('button') ?? []);
        const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
        const next = e.key === 'ArrowDown' ? (at + 1) % buttons.length : (at - 1 + buttons.length) % buttons.length;
        buttons[next]?.focus();
    };

    return (
        <div
            ref={ref}
            className='mk-menu'
            role='menu'
            tabIndex={-1}
            aria-label={name ? `Options for ${name}` : 'Options'}
            style={{ left: position?.left ?? request.x, top: position?.top ?? request.y, width: MENU_WIDTH, visibility: position ? 'visible' : 'hidden' }}
            onKeyDown={onKeyDown}
            onContextMenu={e => e.preventDefault()}
        >
            {groups.map((group, g) => (
                <React.Fragment key={group[0]?.label ?? g}>
                    {g > 0 && <div className='mk-menu__sep' role='separator' />}
                    {group.map(entry => (
                        <button
                            key={entry.label}
                            type='button'
                            role='menuitem'
                            className='mk-menu__item'
                            onClick={() => {
                                setRequest(null);
                                entry.run();
                            }}
                        >
                            {entry.label}
                        </button>
                    ))}
                </React.Fragment>
            ))}
        </div>
    );
};
