import { describe, expect, it } from 'vitest';

import { closeness, orderGroups, orderResults } from './searchOrder';

describe('closeness', () => {
    it('puts the exact name first, then a start, then a word inside, then the rest', () => {
        expect([ 'Scream', 'Scream 2', 'The Scream', 'Icescream' ].map(name => closeness(name, 'scream'))).toEqual([ 0, 1, 2, 3 ]);
    });

    it('ignores capitals and punctuation', () => {
        expect(closeness('Spider-Man', 'spider man')).toBe(0);
        expect(closeness('M*A*S*H', '')).toBe(3);
    });
});

describe('orderResults', () => {
    it('lists the closest names first, and a franchise in release order', () => {
        const films = [
            { Name: 'The Scream', ProductionYear: 1990 },
            { Name: 'Scream 3', ProductionYear: 2000 },
            { Name: 'Scream 2', ProductionYear: 1997 },
            { Name: 'Scream', ProductionYear: 2022 }
        ];
        expect(orderResults(films, 'Scream').map(f => f.Name)).toEqual([ 'Scream', 'Scream 2', 'Scream 3', 'The Scream' ]);
    });
});

describe('orderGroups', () => {
    it('puts the artist with exactly that name above an album and a song that only start with it', () => {
        const albums = { items: [ { Name: 'Breaking Benjamin: Live' } ] };
        const songs = { items: [ { Name: 'Not Breaking Benjamin' } ] };
        const artists = { items: [ { Name: 'Breaking Benjamin' } ] };
        expect(orderGroups([ albums, { items: [] }, songs, artists ], 'breaking benjamin')).toEqual([ artists, albums, songs ]);
    });

    it('keeps the usual order when groups are equally close', () => {
        const films = { items: [ { Name: 'Dune' } ] };
        const books = { items: [ { Name: 'Dune' } ] };
        expect(orderGroups([ films, books ], 'dune')[0]).toBe(films);
    });
});
