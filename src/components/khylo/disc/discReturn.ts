import { playbackManager } from 'components/playback/playbackmanager';
import Events from 'utils/events';

/**
 * A disc goes back to its own menu, as on a DVD player: when the film ends, however it was started, and after anything
 * that was started from the menu. This notes what has just ended, and the film's page opens the menu again.
 */
interface DiscReturn { itemId: string; state?: string; stoppedAt: number }
interface StopInfo {
    nextItem?: unknown;
    state?: {
        NowPlayingItem?: { Id?: string; RunTimeTicks?: number };
        PlayState?: { PositionTicks?: number };
    };
}

// Coming back later than this means the person went somewhere else first
const RETURN_WINDOW_MS = 10000;
// A film counts as ended this close to its end
const END_TICKS = 15 * 10000000;

let started: { itemId: string; state: string } | undefined;
let ended: DiscReturn | undefined;

const onStop = (_e: unknown, info?: StopInfo) => {
    // A trailer or intro before the film isn't the end of it
    if (info?.nextItem) return;
    const item = info?.state?.NowPlayingItem;
    const position = info?.state?.PlayState?.PositionTicks ?? 0;
    const isOver = Boolean(item?.RunTimeTicks && position >= item.RunTimeTicks - END_TICKS);
    const fromMenu = started && (!item?.Id || item.Id === started.itemId) ? started : undefined;
    started = undefined;
    if (fromMenu) ended = { ...fromMenu, stoppedAt: Date.now() };
    else if (isOver && item?.Id) ended = { itemId: item.Id, stoppedAt: Date.now() };
};

Events.on(playbackManager, 'playbackstop', onStop);

/** Something is starting from a disc's own menu. */
export const rememberDiscMenu = (itemId: string, state: string) => {
    started = { itemId, state };
};

/** If this disc has just ended: where its menu goes on from. Asking again gives nothing. */
export const takeDiscReturn = (itemId?: string) => {
    const found = ended;
    if (!found || found.itemId !== itemId) return undefined;
    ended = undefined;
    return Date.now() - found.stoppedAt < RETURN_WINDOW_MS ? { state: found.state } : undefined;
};
