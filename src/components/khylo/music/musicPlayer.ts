import { useSyncExternalStore } from 'react';
import type { BaseItemDto } from '@khylo/sdk/lib/generated-client/models/base-item-dto';

import { playbackManager } from 'components/playback/playbackmanager';
import { playMediaItem } from 'components/khylo/media/mediaUtils';
import Events from 'utils/events';

/**
 * What the music player is doing, read once for the whole app: the floating bar, Now Playing and every page's play
 * buttons and equalizer bars all look at the same snapshot. One set of listeners on the player, however many screens
 * are open.
 */

export type RepeatMode = 'RepeatNone' | 'RepeatAll' | 'RepeatOne';

export interface MusicPlayerState {
    /** The song (or other audio) loaded now; null when nothing is, or when a video is playing. */
    item: BaseItemDto | null;
    isPaused: boolean;
    /** Waiting for the stream (a spinner replaces the play glyph). */
    isBuffering: boolean;
    positionTicks: number;
    durationTicks: number;
    canSeek: boolean;
    /** 0 to 100. */
    volume: number;
    isMuted: boolean;
    canSetVolume: boolean;
    shuffle: boolean;
    repeat: RepeatMode;
    /** Where the queue came from ("Glasshouse", "Night Drive"), when a page said so. */
    playingFrom: string | null;
    /** The album, playlist, artist or genre it came from, so that card's play button shows pause. */
    playingFromId: string | null;
    /** Bumped when the queue changes (added, removed, moved), so Up next reloads. */
    queueVersion: number;
}

const EMPTY: MusicPlayerState = {
    item: null,
    isPaused: true,
    isBuffering: false,
    positionTicks: 0,
    durationTicks: 0,
    canSeek: false,
    volume: 100,
    isMuted: false,
    canSetVolume: false,
    shuffle: false,
    repeat: 'RepeatNone',
    playingFrom: null,
    playingFromId: null,
    queueVersion: 0
};

/* eslint-disable @typescript-eslint/no-explicit-any */
// Looked up on use: the playback manager may not be ready when this module loads
const pm = () => playbackManager as any;
/* eslint-enable @typescript-eslint/no-explicit-any */

let state: MusicPlayerState = EMPTY;
let playingFrom: string | null = null;
let playingFromId: string | null = null;
// Where the next queue comes from, said just before it starts; a queue started any other way clears it
let pendingFrom: { name: string | null; id: string | null; at: number } | null = null;
// The entries of the queue playing now: a song that is not one of them means a new queue has started
let knownQueue = new Set<string>();
let queueVersion = 0;
const listeners = new Set<() => void>();
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let boundPlayer: any = null;
let started = false;
let lastTimeUpdate = 0;

// Music only: audiobooks keep their own player page and bar
const isAudioItem = (item?: BaseItemDto | null) => Boolean(item)
    && item!.MediaType === 'Audio'
    && String(item!.Type) !== 'AudioBook'
    && String(item!.MediaType) !== 'AudioBook';

// The same snapshot without the clock: pages (cards, song lists) only need to know which song is on and whether it is
// paused, and must not redraw a 500-song list four times a second while it plays
let status: MusicPlayerState = EMPTY;
const sameStatus = (a: MusicPlayerState, b: MusicPlayerState) => (Object.keys(a) as (keyof MusicPlayerState)[])
    .every(key => key === 'positionTicks' || a[key] === b[key]);

function publish(next: MusicPlayerState) {
    state = next;
    // The old player bar steps aside the moment music is on (the floating bar carries it)
    document.documentElement.classList.toggle('khylo-music-bar-on', Boolean(next.item));
    if (!sameStatus(status, next)) status = next;
    listeners.forEach(listener => {
        listener();
    });
}

function read(buffering = state.isBuffering) {
    const player = pm().getCurrentPlayer?.();
    if (!player) {
        publish({ ...EMPTY, playingFrom, playingFromId, queueVersion });
        return;
    }
    const playerState = pm().getPlayerState(player) ?? {};
    const item: BaseItemDto | null = playerState.NowPlayingItem ?? null;
    if (!isAudioItem(item)) {
        publish({ ...EMPTY, playingFrom, playingFromId, queueVersion });
        return;
    }
    const playState = playerState.PlayState ?? {};
    const duration = Number(pm().duration(player)) || item?.RunTimeTicks || 0;
    const positionMs = Number(pm().currentTime(player));
    const commands: string[] = pm().getPlayerInfo?.()?.supportedCommands ?? [];
    publish({
        item,
        isPaused: Boolean(playState.IsPaused),
        isBuffering: buffering && !playState.IsPaused,
        positionTicks: Number.isFinite(positionMs) ? positionMs * 10000 : (playState.PositionTicks ?? 0),
        durationTicks: duration,
        canSeek: playState.CanSeek !== false && duration > 0,
        volume: typeof playState.VolumeLevel === 'number' ? playState.VolumeLevel : state.volume,
        isMuted: Boolean(playState.IsMuted),
        canSetVolume: commands.includes('SetVolume'),
        shuffle: pm().getQueueShuffleMode?.(player) === 'Shuffle',
        repeat: (pm().getRepeatMode?.(player) as RepeatMode) || 'RepeatNone',
        playingFrom,
        playingFromId,
        queueVersion
    });
}

const onChange = () => read();

function rememberQueue() {
    const p = pm().getCurrentPlayer?.();
    if (!p) return;
    void Promise.resolve(pm().getPlaylist(p)).then((items: BaseItemDto[] | undefined) => {
        knownQueue = new Set((items ?? []).map(entry => entry.PlaylistItemId).filter((id): id is string => Boolean(id)));
    }).catch(() => undefined);
}

// A song starts: if it is not part of the queue that was playing, a new queue began, from a music page (which said where
// from just before) or from anywhere else (Home, search, another device), which clears "Playing from"
const onStart = () => {
    const p = pm().getCurrentPlayer?.();
    const entryId: string | undefined = p ? pm().getCurrentPlaylistItemId?.(p) : undefined;
    if (entryId && !knownQueue.has(entryId)) {
        const fresh = pendingFrom && Date.now() - pendingFrom.at < 20000 ? pendingFrom : null;
        playingFrom = fresh?.name ?? null;
        playingFromId = fresh?.id ?? null;
        pendingFrom = null;
        knownQueue = new Set([ entryId ]);
        rememberQueue();
    }
    read();
};
const onWaiting = () => read(true);
const onPlaying = () => read(false);
const onTime = () => {
    // A few times a second is plenty for a seek line and a clock
    const now = Date.now();
    if (now - lastTimeUpdate < 250) return;
    lastTimeUpdate = now;
    read(false);
};
const onQueue = () => {
    queueVersion += 1;
    rememberQueue();
    read();
};

const PLAYER_EVENTS: [string, () => void][] = [
    [ 'playbackstart', onStart ],
    [ 'playbackstop', onChange ],
    [ 'statechange', onChange ],
    [ 'pause', onChange ],
    [ 'unpause', onPlaying ],
    [ 'waiting', onWaiting ],
    [ 'timeupdate', onTime ],
    [ 'volumechange', onChange ],
    [ 'repeatmodechange', onChange ],
    [ 'shufflequeuemodechange', onQueue ],
    [ 'playlistitemadd', onQueue ],
    [ 'playlistitemremove', onQueue ],
    [ 'playlistitemmove', onQueue ]
];

function bind() {
    const player = pm().getCurrentPlayer?.() ?? null;
    if (player === boundPlayer) return;
    if (boundPlayer) PLAYER_EVENTS.forEach(([ name, fn ]) => {
        Events.off(boundPlayer, name, fn);
    });
    boundPlayer = player;
    if (boundPlayer) PLAYER_EVENTS.forEach(([ name, fn ]) => {
        Events.on(boundPlayer, name, fn);
    });
    read(false);
}

function start() {
    if (started) return;
    started = true;
    Events.on(playbackManager, 'playerchange', bind);
    bind();
}

function subscribe(listener: () => void) {
    start();
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

const getSnapshot = () => state;

/** The player's state, kept current. */
export function useMusicPlayer(): MusicPlayerState {
    return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

const getStatus = () => status;

/**
 * Which song is on, paused or not, shuffle and repeat, where it plays from: everything but the clock (its positionTicks is
 * not kept current). For pages and lists, so they redraw when the song changes, not while it plays.
 */
export function useMusicStatus(): MusicPlayerState {
    return useSyncExternalStore(subscribe, getStatus, getStatus);
}

/** Says where the next queue comes from, for Now Playing's "Playing from" line and the play buttons of that card. */
export function setPlayingFrom(name?: string | null, id?: string | null) {
    playingFrom = name || null;
    playingFromId = id || null;
    pendingFrom = { name: playingFrom, id: playingFromId, at: Date.now() };
    publish({ ...state, playingFrom, playingFromId });
}

/** True while this album, playlist, artist or genre is what the player is playing from. */
export function isPlayingFrom(player: MusicPlayerState, item?: BaseItemDto | null, key?: string | null): boolean {
    if (!player.item) return false;
    const id = key ?? item?.Id;
    if (!id) return false;
    if (player.playingFromId) return player.playingFromId === id;
    // Started elsewhere (another device, the old pages): an album is playing when its song is
    if (item?.Type === 'MusicAlbum') return player.item.AlbumId === id;
    if (item?.Type === 'Audio') return player.item.Id === id;
    return false;
}

const player = () => pm().getCurrentPlayer?.();

export const musicControls = {
    togglePlay() {
        const p = player();
        if (p) pm().playPause(p);
    },
    next() {
        const p = player();
        if (p) pm().nextTrack(p);
    },
    /** Back to the start of the song, or to the one before when it has only just started. */
    previous() {
        const p = player();
        if (!p) return;
        if (pm().currentTime(p) >= 5000 || pm().getCurrentPlaylistIndex(p) <= 0) {
            pm().seekPercent(0, p);
            return;
        }
        pm().previousTrack(p);
    },
    seekTicks(ticks: number) {
        const p = player();
        if (p) pm().seek(Math.max(0, Math.round(ticks)), p);
    },
    /** Jumps by some seconds (negative goes back). */
    skip(seconds: number) {
        const p = player();
        if (!p) return;
        const now = Number(pm().currentTime(p)) * 10000;
        const end = state.durationTicks || Number.MAX_SAFE_INTEGER;
        pm().seek(Math.min(end - 10000, Math.max(0, now + seconds * 10000000)), p);
    },
    setVolume(value: number) {
        const p = player();
        if (!p) return;
        const next = Math.max(0, Math.min(100, Math.round(value)));
        if (pm().isMuted(p) && next > 0) pm().setMute(false, p);
        pm().setVolume(next, p);
    },
    toggleMute() {
        const p = player();
        if (p) pm().toggleMute(undefined, p);
    },
    toggleShuffle() {
        const p = player();
        if (p) pm().toggleQueueShuffleMode(p);
    },
    /** Off, then the whole queue, then this song. */
    cycleRepeat() {
        const p = player();
        if (!p) return;
        const order: RepeatMode[] = [ 'RepeatNone', 'RepeatAll', 'RepeatOne' ];
        const current = (pm().getRepeatMode(p) as RepeatMode) || 'RepeatNone';
        pm().setRepeatMode(order[(order.indexOf(current) + 1) % order.length], p);
    },
    stop() {
        const p = player();
        if (p) pm().stop(p);
    }
};

/** The queue as it stands, and where the song playing now is in it. */
export async function readQueue(): Promise<{ items: BaseItemDto[]; currentId: string | null }> {
    const p = player();
    if (!p) return { items: [], currentId: null };
    const items: BaseItemDto[] = (await pm().getPlaylist(p)) ?? [];
    return { items, currentId: pm().getCurrentPlaylistItemId(p) ?? null };
}

export function playQueueItem(playlistItemId?: string | null) {
    const p = player();
    if (p && playlistItemId) pm().setCurrentPlaylistItem(playlistItemId, p);
}

export function removeFromQueue(playlistItemIds: string[]) {
    const p = player();
    if (p && playlistItemIds.length) pm().removeFromPlaylist(playlistItemIds, p);
}

/** Plays these right after the song playing now. */
export function queueNext(items: BaseItemDto[]) {
    if (items.length) pm().queueNext({ items });
}

/** Adds these to the end of the queue. */
export function queueLast(items: BaseItemDto[]) {
    if (items.length) pm().queue({ items });
}

/** Songs like this one, through the server's instant mix. */
export function playInstantMix(item: BaseItemDto) {
    pm().instantMix(item);
}

/**
 * Plays an album, playlist, artist, song or a list of songs from a music page, and says where it came from (Now Playing's
 * "Playing from" line, and the pause glyph on that card's play button).
 */
export function playMusic(
    item: BaseItemDto,
    options?: { items?: BaseItemDto[]; startIndex?: number; shuffle?: boolean },
    from?: { name?: string | null; id?: string | null }
) {
    setPlayingFrom(from?.name ?? item.Name, from?.id ?? item.Id);
    playMediaItem(item, options);
}

/**
 * Stops the music, if any is playing: video that plays outside the player (Multi View, a disc's own menu) calls this
 * first, so music and video never play together.
 */
export function stopMusic() {
    if (state.item) musicControls.stop();
}
