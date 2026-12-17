import { describe, expect, it } from 'vitest';

import { orderSeasons, seasonToOpen } from './seasonOrder';

const listed = [ { Id: 's22', IndexNumber: 22 }, { Id: 's0', IndexNumber: 0 }, { Id: 's1', IndexNumber: 1 }, { Id: 'extras' }, { Id: 's2', IndexNumber: 2 } ];
const seasons = orderSeasons(listed);

describe('orderSeasons', () => {
    it('counts up from season 1, whatever order the server lists them in', () => {
        expect(seasons.map(s => s.Id)).toEqual([ 's1', 's2', 's22', 's0', 'extras' ]);
    });
});

describe('seasonToOpen', () => {
    it('opens the season of the next episode, by id or else by number', () => {
        expect(seasonToOpen(seasons, { SeasonId: 's22', ParentIndexNumber: 22 })?.Id).toBe('s22');
        expect(seasonToOpen(seasons, { ParentIndexNumber: 2 })?.Id).toBe('s2');
        expect(seasonToOpen(seasons, { SeasonId: 'gone', ParentIndexNumber: 0 })?.Id).toBe('s0');
    });

    it('opens the lowest real season when there is no next episode', () => {
        expect(seasonToOpen(seasons, null)?.Id).toBe('s1');
        expect(seasonToOpen([], null)).toBeUndefined();
    });
});
