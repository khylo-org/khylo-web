import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';

import type { BaseItemDto } from '@khylo/sdk/lib/generated-client/models/base-item-dto';

import { closeNowPlaying } from './musicUi';

/** Goes to a page, closing Now Playing first so the page never changes out of sight behind it. */
export function useMusicGo() {
    const navigate = useNavigate();
    return useCallback((path: string) => {
        closeNowPlaying();
        navigate(path);
    }, [ navigate ]);
}

export const albumPath = (id?: string | null) => `/details?id=${id ?? ''}`;
export const artistPath = (id?: string | null) => `/music?artistId=${id ?? ''}`;

/** The grey line under an album card: "2021 · Artist". */
export function albumSubtitle(album: BaseItemDto): string {
    return [ album.ProductionYear, album.AlbumArtist ?? album.Artists?.[0] ].filter(Boolean).join(' · ') || 'Album';
}

/** "Album", "Single" (3 songs or fewer) or "EP" (4 to 6). */
export function albumKind(songCount?: number | null): string {
    if (!songCount) return 'Album';
    if (songCount <= 3) return 'Single';
    if (songCount <= 6) return 'EP';
    return 'Album';
}

const hash = (text: string) => {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) {
        h ^= text.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return h >>> 0;
};

/**
 * A shuffled order that stays put: the same seed always puts the same things in the same places, so a quiet refresh
 * (new music arriving) adds to a random shelf without reshuffling it under the mouse.
 */
export function seededOrder<T extends { Id?: string | null; Name?: string | null }>(items: readonly T[], seed: number): T[] {
    return [ ...items ].sort((a, b) => hash(`${seed}:${a.Id ?? a.Name}`) - hash(`${seed}:${b.Id ?? b.Name}`));
}

/** A seed per visit to the music section: shelves keep their order until the page is opened again. */
export function newSeed(): number {
    return Math.floor(Math.random() * 1e9);
}
