import { describe, expect, it } from 'vitest';

import type { BaseItemDto } from '@khylo/sdk/lib/generated-client/models/base-item-dto';

import { albumKind, isOtherVersion, popularOrder } from './musicRules';

const minutes = (count: number) => count * 600_000_000;

describe('albumKind', () => {
    it('goes by what the name says first', () => {
        expect(albumKind('Shallow Bay EP', 9, minutes(50))).toBe('EP');
        expect(albumKind('Firefly - Single', 4, minutes(16))).toBe('Single');
        expect(albumKind('Going Deep', 12, minutes(50))).toBe('Album');
    });

    it('goes by the songs and how long they run', () => {
        expect(albumKind('A', 1, minutes(4))).toBe('Single');
        expect(albumKind('A', 3, minutes(12))).toBe('Single');
        expect(albumKind('A', 3, minutes(18))).toBe('EP');
        expect(albumKind('A', 5, minutes(22))).toBe('EP');
        expect(albumKind('A', 5, minutes(55))).toBe('Album');
        expect(albumKind('A', 12, minutes(45))).toBe('Album');
        expect(albumKind('A', null, null)).toBe('Album');
    });
});

describe('isOtherVersion', () => {
    it('knows a take on a song from the song', () => {
        expect([ 'Ashes (Instrumental)', 'Ashes - Acoustic', 'Ashes (Live at Wembley)', 'Ashes [Radio Edit]', 'Ashes (2011 Remaster)' ].every(isOtherVersion)).toBe(true);
        expect([ 'Ashes', 'Live Forever', 'Demons', 'Radio Ga Ga', 'Ashes (feat. Someone)' ].some(isOtherVersion)).toBe(false);
    });
});

describe('popularOrder', () => {
    it('puts plays first, then real songs, and otherwise keeps the order', () => {
        const song = (Name: string, PlayCount = 0) => ({ Name, UserData: { PlayCount } }) as BaseItemDto;
        const list = [ song('C (Instrumental)'), song('B'), song('A'), song('D (Live in Rome)', 3) ];
        expect(popularOrder(list).map(s => s.Name)).toEqual([ 'D (Live in Rome)', 'B', 'A', 'C (Instrumental)' ]);
    });
});
