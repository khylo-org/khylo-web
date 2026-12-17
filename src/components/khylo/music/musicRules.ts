import type { BaseItemDto } from '@khylo/sdk/lib/generated-client/models/base-item-dto';

const TICKS_PER_MINUTE = 600_000_000;

/** "Album", "EP" or "Single": what its name says, else by how many songs it has and how long it runs. */
export function albumKind(name?: string | null, songCount?: number | null, ticks?: number | null): string {
    const title = (name ?? '').trim();
    if (/\bep[)\]]?$/i.test(title)) return 'EP';
    if (/\bsingle[)\]]?$/i.test(title)) return 'Single';
    if (!songCount) return 'Album';
    const minutes = (ticks ?? 0) / TICKS_PER_MINUTE;
    if (songCount <= 3) return minutes <= 12 ? 'Single' : 'EP';
    if (songCount <= 6) return minutes <= 40 ? 'EP' : 'Album';
    return 'Album';
}

const OTHER_TAKE = /\b(instrumental|karaoke|acoustic|demo|remix)\b/i;
const IN_BRACKETS = /[([][^()[\]]*[)\]]/g;
const OTHER_TAKE_IN_BRACKETS = /\b(live|version|edit|mix|remaster|remastered|radio)\b/i;

/** An instrumental, a remix, "(Live at ...)": a take on a song rather than the song people mean. */
export const isOtherVersion = (name?: string | null): boolean => {
    const title = name ?? '';
    return OTHER_TAKE.test(title) || (title.match(IN_BRACKETS) ?? []).some(part => OTHER_TAKE_IN_BRACKETS.test(part));
};

/** An artist's Popular: the most played first, then the real songs before other versions of them, then the server's order. */
export function popularOrder(songs: readonly BaseItemDto[]): BaseItemDto[] {
    const plays = (song: BaseItemDto) => song.UserData?.PlayCount ?? 0;
    return [ ...songs ].sort((a, b) => plays(b) - plays(a) || Number(isOtherVersion(a.Name)) - Number(isOtherVersion(b.Name)));
}
