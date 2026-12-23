import { describe, expect, it, vi } from 'vitest';

import { isReadingNews, keepBooksOutOfApiClient, leaveOutLibraries, leaveOutOfAnswer, leaveOutOfRequest } from './withoutBooks';

const excluded = (url: string) => new URLSearchParams(url.split('?')[1]).get('excludeItemTypes');

describe('books and comics stay out of the web app', () => {
    it('asks the server to leave them out of every list', () => {
        expect(excluded(leaveOutOfRequest('/a/Items?recursive=true'))).toBe('Book,Comic');
        expect(excluded(leaveOutOfRequest('/a/Users/1/Items'))).toBe('Book,Comic');
        expect(excluded(leaveOutOfRequest('/a/UserItems/Resume?limit=5'))).toBe('Book,Comic');
        expect(excluded(leaveOutOfRequest('/a/Items?ExcludeItemTypes=Movie'))).toBe('Movie,Book,Comic');
    });

    it('keeps repeated values and leaves other requests as they are', () => {
        expect(leaveOutOfRequest('/a/Items?ids=1&ids=2')).toContain('ids=1&ids=2');
        expect(leaveOutOfRequest('/a/Items/42?userId=1')).toBe('/a/Items/42?userId=1');
        expect(leaveOutOfRequest('/a/System/Info')).toBe('/a/System/Info');
    });

    it('takes them out of an answer, and keeps audiobooks', () => {
        const items = [ { Type: 'Book' }, { Type: 'AudioBook' }, { Type: 'Comic' }, { Type: 'Movie' } ];
        expect(leaveOutOfAnswer(items)).toEqual([ { Type: 'AudioBook' }, { Type: 'Movie' } ]);
        expect(leaveOutOfAnswer({ Items: items, TotalRecordCount: 10 })).toEqual({ Items: [ { Type: 'AudioBook' }, { Type: 'Movie' } ], TotalRecordCount: 8 });
        expect(leaveOutOfAnswer(null)).toBeNull();
        expect(leaveOutOfAnswer('text')).toBe('text');
    });

    it('hides comics, and Books libraries without audiobooks', async () => {
        const views = { Items: [
            { Id: 'm', CollectionType: 'movies' }, { Id: 'c', CollectionType: 'comics' }, { Id: 'a', CollectionType: 'audiobooks' },
            { Id: 'read', CollectionType: 'books' }, { Id: 'both', CollectionType: 'books' }
        ] };
        const ask = vi.fn(async (url: string) => ({ Items: url.includes('parentId=both') ? [ {} ] : [] }));
        const out = await leaveOutLibraries('/a/UserViews?userId=u', views, ask);
        expect(out.Items.map(v => v.Id)).toEqual([ 'm', 'a', 'both' ]);
        expect(ask.mock.calls[0][0]).toMatch(/^\/a\/Items\?parentId=read&.*userId=u$/);
    });

    it('knows the bell messages about books and comics from the rest', () => {
        expect([ 'New book: Dracula', '24 new books', 'New comic: Little Nemo', '10 new comics' ].every(isReadingNews)).toBe(true);
        expect([ 'New audiobook: Dracula', '3 new audiobooks', 'New movie: The Book of Eli', '2 new episodes of Books', undefined ].some(isReadingNews)).toBe(false);
    });

    it('covers the older pages, but not the dashboard', async () => {
        const fetch = vi.fn(async (request: { url: string }) => ({ Asked: request.url, Items: [ { Type: 'Book' } ], TotalRecordCount: 1 }));
        const client = { fetch };
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        keepBooksOutOfApiClient(client as any);
        const request = { url: '/a/Users/1/Items', type: 'GET', dataType: 'json' };
        window.location.hash = '#/home';
        expect((await client.fetch(request)).Items).toEqual([]);
        window.location.hash = '#/dashboard/metadata';
        expect((await client.fetch(request)).Items).toHaveLength(1);
        expect(fetch.mock.calls[1][0].url).toBe('/a/Users/1/Items');
    });
});
