import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type FC } from 'react';
import { useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import classNames from 'classnames';

import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import CloseIcon from '@mui/icons-material/Close';
import FavoriteIcon from '@mui/icons-material/Favorite';
import FavoriteBorderIcon from '@mui/icons-material/FavoriteBorder';
import MoreHorizIcon from '@mui/icons-material/MoreHoriz';
import RepeatIcon from '@mui/icons-material/Repeat';
import RepeatOneIcon from '@mui/icons-material/RepeatOne';
import ShuffleIcon from '@mui/icons-material/Shuffle';
import SkipNextIcon from '@mui/icons-material/SkipNext';
import SkipPreviousIcon from '@mui/icons-material/SkipPrevious';

import type { BaseItemDto } from '@khylo/sdk/lib/generated-client/models/base-item-dto';
import { getInstantMixApi } from '@khylo/sdk/lib/utils/api/instant-mix-api';
import { getLyricApi } from '@khylo/sdk/lib/utils/api/lyric-api';

import { useApi } from 'hooks/useApi';
import { repeatLabel, VolumeGlyph } from './KhyloPlayerBar';
import { MusicChip, MusicCover, MusicEqualizer, MusicIconButton, MusicPlayButton, MusicSlider, MusicWash, clockTime } from './MusicKit';
import { openMusicMenu } from './MusicMenu';
import { musicArtUrl, trackTime } from './musicArt';
import { artistPath, useMusicGo } from './musicNav';
import { musicControls, playMusic, playQueueItem, readQueue, removeFromQueue, useMusicPlayer } from './musicPlayer';
import { closeNowPlaying, onMusicUi, type NowPlayingTab } from './musicUi';
import { useFavorites } from './useFavorites';
import './KhyloNowPlaying.scss';

const TABS: { id: NowPlayingTab; label: string }[] = [
    { id: 'queue', label: 'Up next' },
    { id: 'lyrics', label: 'Lyrics' },
    { id: 'related', label: 'Related' }
];

/** The size of the cover: as big as the window allows, between 170 and 440. */
function useCoverSize(): number {
    const measure = () => {
        const narrow = window.innerWidth <= 760;
        if (narrow) return Math.max(170, Math.min(340, window.innerWidth - 64));
        return Math.max(170, Math.min(440, window.innerHeight - 282, (window.innerWidth - 96) * 0.4));
    };
    const [ size, setSize ] = useState(measure);
    useEffect(() => {
        const onResize = () => setSize(measure());
        window.addEventListener('resize', onResize);
        return () => window.removeEventListener('resize', onResize);
    }, []);
    return size;
}

/** A song in Up next or Related. */
const ListRow: FC<{
    song: BaseItemDto;
    current?: boolean;
    paused?: boolean;
    onPlay: () => void;
    onRemove?: () => void;
}> = ({ song, current, paused, onPlay, onRemove }) => {
    const { api } = useApi();
    const artists = song.ArtistItems?.length ? song.ArtistItems.map(a => a.Name).join(', ') : (song.Artists?.join(', ') ?? '');
    return (
        <div
            className={classNames('knp-row', { 'knp-row--current': current })}
            role='listitem'
            tabIndex={0}
            onClick={onPlay}
            onKeyDown={e => {
                if (e.key === 'Enter' && e.target === e.currentTarget) onPlay();
            }}
            onContextMenu={e => openMusicMenu(e, { item: song })}
            data-current={current || undefined}
        >
            <MusicCover src={musicArtUrl(api, song, 96)} name={song.Album ?? song.Name} className='knp-row__cover' />
            <span className='knp-row__text'>
                <span className='knp-row__name'>{song.Name}</span>
                <span className='knp-row__artist'>{artists}</span>
            </span>
            {current ? <MusicEqualizer paused={paused} /> : null}
            <span className='knp-row__time'>{trackTime(song.RunTimeTicks)}</span>
            {onRemove && !current ? (
                <button
                    type='button'
                    className='knp-row__remove'
                    aria-label={`Remove ${song.Name} from Up next`}
                    onClick={e => {
                        e.stopPropagation();
                        onRemove();
                    }}
                >
                    <CloseIcon />
                </button>
            ) : <span className='knp-row__remove-space' />}
        </div>
    );
};

/** Up next: the queue, the song playing now at the top, earlier songs a scroll above. */
const UpNext: FC<{ queue: BaseItemDto[]; currentId: string | null; paused: boolean }> = ({ queue, currentId, paused }) => {
    const listRef = useRef<HTMLDivElement>(null);
    const currentIndex = queue.findIndex(song => song.PlaylistItemId === currentId);

    useLayoutEffect(() => {
        const list = listRef.current;
        const row = list?.querySelector<HTMLElement>('[data-current]');
        if (list && row) list.scrollTop = row.offsetTop - list.offsetTop;
    }, [ currentId, queue.length ]);

    if (queue.length === 0) return <p className='knp-empty'>Nothing queued.</p>;
    return (
        <div className='knp-list' ref={listRef} role='list' aria-label='Up next'>
            {queue.map((song, index) => (
                <ListRow
                    key={song.PlaylistItemId ?? `${song.Id}-${index}`}
                    song={song}
                    current={index === currentIndex}
                    paused={paused}
                    onPlay={() => (index === currentIndex ? musicControls.togglePlay() : playQueueItem(song.PlaylistItemId))}
                    onRemove={song.PlaylistItemId ? () => removeFromQueue([ song.PlaylistItemId! ]) : undefined}
                />
            ))}
        </div>
    );
};

/** The words, following the song when the file has times. A click on a line goes there. */
const Lyrics: FC<{ item: BaseItemDto; positionTicks: number }> = ({ item, positionTicks }) => {
    const { api } = useApi();
    const listRef = useRef<HTMLDivElement>(null);
    const { data, isLoading } = useQuery({
        queryKey: [ 'KhyloLyrics', item.Id ],
        queryFn: async () => {
            try {
                return (await getLyricApi(api!).getLyrics({ itemId: item.Id! })).data.Lyrics ?? [];
            } catch {
                return [];
            }
        },
        enabled: Boolean(api && item.Id),
        staleTime: 10 * 60 * 1000
    });
    const lines = data ?? [];
    const timed = lines.length > 0 && lines.some(line => typeof line.Start === 'number' && line.Start > 0);
    let current = -1;
    if (timed) {
        for (let i = 0; i < lines.length; i++) {
            if ((lines[i].Start ?? 0) <= positionTicks) current = i;
            else break;
        }
    }

    // The current line stays about a third of the way down
    useEffect(() => {
        const list = listRef.current;
        const row = list?.querySelector<HTMLElement>(`[data-line="${current}"]`);
        if (!list || !row) return;
        list.scrollTo({ top: row.offsetTop - list.offsetTop - list.clientHeight / 3, behavior: 'smooth' });
    }, [ current ]);

    if (isLoading) return <div className='knp-lyrics' />;
    if (lines.length === 0) return <p className='knp-empty'>No lyrics for this song.</p>;
    return (
        <div className={classNames('knp-lyrics', { 'knp-lyrics--timed': timed })} ref={listRef}>
            {lines.map((line, i) => (timed ? (
                <button
                    type='button'
                    key={i}
                    data-line={i}
                    className={classNames('knp-lyrics__line', { 'is-current': i === current })}
                    onClick={() => musicControls.seekTicks(line.Start ?? 0)}
                >
                    {line.Text || ' '}
                </button>
            ) : (
                <p key={i} className='knp-lyrics__plain'>{line.Text || ' '}</p>
            )))}
        </div>
    );
};

/** Related: what the server's instant mix suggests for this song. */
const Related: FC<{ item: BaseItemDto }> = ({ item }) => {
    const { api, user } = useApi();
    const { data, isLoading } = useQuery({
        queryKey: [ 'KhyloRelatedSongs', item.Id, user?.Id ],
        queryFn: async () => ((await getInstantMixApi(api!).getInstantMixFromSong({ itemId: item.Id!, userId: user?.Id, limit: 30 })).data.Items ?? [])
            .filter(song => song.Id !== item.Id),
        enabled: Boolean(api && item.Id),
        staleTime: 5 * 60 * 1000
    });
    const songs = data ?? [];
    if (isLoading) return <div className='knp-list' />;
    if (songs.length === 0) return <p className='knp-empty'>Nothing similar to suggest yet.</p>;
    return (
        <div className='knp-list' role='list' aria-label='Related songs'>
            {songs.map((song, index) => (
                <ListRow
                    key={song.Id}
                    song={song}
                    onPlay={() => playMusic(song, { items: songs, startIndex: index }, { name: `${item.Name ?? 'Song'} radio`, id: `related:${item.Id}` })}
                />
            ))}
        </div>
    );
};

/** Now Playing over the whole window: the cover and controls on the left, Up next / Lyrics / Related on the right. */
export const KhyloNowPlaying: FC = () => {
    const { api } = useApi();
    const player = useMusicPlayer();
    const favorites = useFavorites();
    const go = useMusicGo();
    const { pathname, search } = useLocation();
    const coverSize = useCoverSize();
    const [ open, setOpen ] = useState(false);
    const [ tab, setTab ] = useState<NowPlayingTab>('queue');
    const [ queue, setQueue ] = useState<{ items: BaseItemDto[]; currentId: string | null }>({ items: [], currentId: null });
    const [ seekPreview, setSeekPreview ] = useState<number | null>(null);
    const rootRef = useRef<HTMLDivElement>(null);
    const returnFocus = useRef<HTMLElement | null>(null);

    useEffect(() => onMusicUi(event => {
        if (event.type !== 'nowPlaying') return;
        if (event.open) {
            returnFocus.current = document.activeElement as HTMLElement | null;
            if (event.tab) setTab(event.tab);
        }
        setOpen(event.open);
    }), []);

    const close = useCallback(() => {
        closeNowPlaying();
        returnFocus.current?.focus?.();
    }, []);

    // Any page change closes it first, so a page never changes out of sight behind it
    const firstRoute = useRef(true);
    useEffect(() => {
        if (firstRoute.current) {
            firstRoute.current = false;
            return;
        }
        closeNowPlaying();
    }, [ pathname, search ]);

    // Nothing left to show: close
    useEffect(() => {
        if (open && !player.item) closeNowPlaying();
    }, [ open, player.item ]);

    // The queue, read again whenever it or the song changes
    const itemId = player.item?.Id;
    useEffect(() => {
        if (!open) return undefined;
        let cancelled = false;
        void readQueue().then(result => {
            if (!cancelled) setQueue(result);
        });
        return () => {
            cancelled = true;
        };
    }, [ open, itemId, player.queueVersion ]);

    // Focus goes to the dialog itself, so Space plays and pauses straight away (on the back button it would close it)
    useEffect(() => {
        if (open) rootRef.current?.focus({ preventScroll: true });
    }, [ open ]);

    // Keys while it is open
    useEffect(() => {
        if (!open) return undefined;
        const onKey = (e: KeyboardEvent) => {
            const target = e.target as HTMLElement | null;
            if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
            if (document.querySelector('.mk-menu, .kmx-picker, .kmx-dialog')) return;
            if (e.ctrlKey || e.metaKey || e.altKey) return;
            const onSlider = target?.getAttribute('role') === 'slider';
            switch (e.key) {
                case 'Escape':
                    e.preventDefault();
                    close();
                    break;
                case ' ':
                    if (target?.tagName === 'BUTTON' || target?.getAttribute('role') === 'listitem') return;
                    e.preventDefault();
                    musicControls.togglePlay();
                    break;
                case 'ArrowLeft':
                    if (onSlider) return;
                    e.preventDefault();
                    musicControls.skip(-10);
                    break;
                case 'ArrowRight':
                    if (onSlider) return;
                    e.preventDefault();
                    musicControls.skip(10);
                    break;
                case 'ArrowUp':
                    if (onSlider) return;
                    e.preventDefault();
                    musicControls.setVolume(player.volume + 5);
                    break;
                case 'ArrowDown':
                    if (onSlider) return;
                    e.preventDefault();
                    musicControls.setVolume(player.volume - 5);
                    break;
                case 'm':
                case 'M':
                    musicControls.toggleMute();
                    break;
                case 's':
                case 'S':
                    musicControls.toggleShuffle();
                    break;
                case 'r':
                case 'R':
                    musicControls.cycleRepeat();
                    break;
                default:
                    break;
            }
        };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [ open, close, player.volume ]);

    // The page underneath does not scroll while it is open
    useEffect(() => {
        if (!open) return undefined;
        document.documentElement.classList.add('khylo-now-playing-open');
        return () => document.documentElement.classList.remove('khylo-now-playing-open');
    }, [ open ]);

    const queueAfter = useMemo(() => {
        const index = queue.items.findIndex(song => song.PlaylistItemId === queue.currentId);
        return index >= 0 ? queue.items.slice(index + 1) : [];
    }, [ queue ]);

    const { item } = player;
    if (!open || !item) return null;

    const duration = player.durationTicks;
    const position = seekPreview !== null ? seekPreview * duration : player.positionTicks;
    const remaining = Math.max(0, duration - position);
    const fav = favorites.isFavorite(item);
    const artist = item.ArtistItems?.[0] ?? item.AlbumArtists?.[0];
    const artistNames = item.ArtistItems?.length ? item.ArtistItems.map(a => a.Name).join(', ') : (item.Artists?.join(', ') || item.AlbumArtist || '');
    const k = Math.min(1, coverSize / 330);
    const scaled = (n: number) => Math.round(n * k) as 32 | 36 | 42 | 44 | 48;

    return (
        <div className='knp' ref={rootRef} role='dialog' aria-modal='true' aria-label='Now Playing' tabIndex={-1}>
            <MusicWash variant='now' src={musicArtUrl(api, item, 64)} name={item.Album ?? item.Name} />

            <div className='knp__top'>
                <MusicIconButton className='knp__back' size={42} glyph={24} label='Close Now Playing' onClick={close}>
                    <ArrowBackIcon />
                </MusicIconButton>
                <div className='knp__from'>
                    <span className='knp__from-label'>Playing from</span>
                    <span className='knp__from-name'>{player.playingFrom ?? item.Album ?? 'Your library'}</span>
                </div>
                <MusicIconButton size={42} glyph={24} label={`More options for ${item.Name ?? ''}`} onClick={e => openMusicMenu(e, { item, from: player.playingFrom ?? undefined, isPlayingNow: true })}>
                    <MoreHorizIcon />
                </MusicIconButton>
            </div>

            <div className='knp__body' style={{ '--knp-cover': `${coverSize}px` } as React.CSSProperties}>
                <div className='knp__left'>
                    <MusicCover src={musicArtUrl(api, item, 900)} name={item.Album ?? item.Name} className='knp__cover' eager />
                    <div className='knp__song'>
                        <div className='knp__text'>
                            <h1 className='knp__title' title={item.Name ?? ''}>{item.Name}</h1>
                            {artist?.Id ? (
                                <a
                                    href={`#${artistPath(artist.Id)}`}
                                    className='knp__artist'
                                    onClick={e => {
                                        if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey) return;
                                        e.preventDefault();
                                        go(artistPath(artist.Id));
                                    }}
                                >
                                    {artistNames}
                                </a>
                            ) : <span className='knp__artist'>{artistNames}</span>}
                        </div>
                        <MusicIconButton size={44} glyph={24} on={fav} pressed={fav} label={fav ? 'Remove from favorites' : 'Add to favorites'} onClick={() => void favorites.toggle(item)}>
                            {fav ? <FavoriteIcon /> : <FavoriteBorderIcon />}
                        </MusicIconButton>
                    </div>

                    <MusicSlider
                        className='knp__seek'
                        fill='white'
                        value={duration > 0 ? player.positionTicks / duration : 0}
                        label='Seek'
                        valueText={`${clockTime(position)} of ${clockTime(duration)}`}
                        disabled={!player.canSeek}
                        onPreview={setSeekPreview}
                        onCommit={v => musicControls.seekTicks(v * duration)}
                    />
                    <div className='knp__times'>
                        <span>{clockTime(position)}</span>
                        <span>-{clockTime(remaining)}</span>
                    </div>

                    <div className='knp__controls'>
                        <MusicIconButton size={scaled(44)} glyph={Math.round(22 * k)} on={player.shuffle} pressed={player.shuffle} label={player.shuffle ? 'Shuffle on' : 'Shuffle off'} onClick={musicControls.toggleShuffle}>
                            <ShuffleIcon />
                        </MusicIconButton>
                        <MusicIconButton size={scaled(48)} glyph={Math.round(30 * k)} transport label='Previous' onClick={musicControls.previous}>
                            <SkipPreviousIcon />
                        </MusicIconButton>
                        <span className='knp__play' style={{ '--knp-k': k } as React.CSSProperties}>
                            <MusicPlayButton size={66} label={player.isPaused ? 'Play' : 'Pause'} playing={!player.isPaused} buffering={player.isBuffering} onClick={musicControls.togglePlay} />
                        </span>
                        <MusicIconButton size={scaled(48)} glyph={Math.round(30 * k)} transport label='Next' onClick={musicControls.next}>
                            <SkipNextIcon />
                        </MusicIconButton>
                        <MusicIconButton size={scaled(44)} glyph={Math.round(22 * k)} on={player.repeat !== 'RepeatNone'} pressed={player.repeat !== 'RepeatNone'} label={repeatLabel(player.repeat)} onClick={musicControls.cycleRepeat}>
                            {player.repeat === 'RepeatOne' ? <RepeatOneIcon /> : <RepeatIcon />}
                        </MusicIconButton>
                    </div>

                    {player.canSetVolume && (
                        <div className='knp__volume'>
                            <MusicIconButton size={36} glyph={20} label={player.isMuted ? 'Unmute' : 'Mute'} pressed={player.isMuted} onClick={musicControls.toggleMute}>
                                <VolumeGlyph volume={player.volume} muted={player.isMuted} />
                            </MusicIconButton>
                            <MusicSlider
                                fill='white'
                                live
                                value={player.isMuted ? 0 : player.volume / 100}
                                label='Volume'
                                valueText={`${player.isMuted ? 0 : player.volume}%`}
                                onCommit={v => musicControls.setVolume(v * 100)}
                            />
                        </div>
                    )}
                </div>

                <div className='knp__right'>
                    <div className='knp__tabs' role='tablist' aria-label='Now Playing'>
                        {TABS.map(t => (
                            <MusicChip key={t.id} role='tab' selected={tab === t.id} onClick={() => setTab(t.id)}>{t.label}</MusicChip>
                        ))}
                        <span className='knp__tabs-gap' />
                        {tab === 'queue' && queueAfter.length > 0 && (
                            <MusicChip onClick={() => removeFromQueue(queueAfter.map(song => song.PlaylistItemId).filter((id): id is string => Boolean(id)))}>Clear up next</MusicChip>
                        )}
                    </div>
                    <div className='knp__panel' role='tabpanel'>
                        {tab === 'queue' && <UpNext queue={queue.items} currentId={queue.currentId} paused={player.isPaused} />}
                        {tab === 'lyrics' && <Lyrics item={item} positionTicks={player.positionTicks} />}
                        {tab === 'related' && <Related item={item} />}
                    </div>
                </div>
            </div>
        </div>
    );
};
