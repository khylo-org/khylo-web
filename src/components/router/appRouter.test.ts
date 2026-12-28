import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { appRouter } from './appRouter';
import { PAGE_SHOWN_EVENT } from './pageShown';

// The router works on the app's history; this stands in for it and records every move it is asked to make
const { fakeHistory } = vi.hoisted(() => {
    type Listener = (update: { location: { pathname: string, search: string } }) => void;
    const listeners: Listener[] = [];
    const history = {
        location: { pathname: '/login', search: '' },
        moves: [] as string[],
        push(path: string) {
            const [ pathname, search ] = path.split('?');
            history.moves.push(path);
            history.location = { pathname, search: search ? `?${search}` : '' };
            history.notify();
        },
        back() {
            history.moves.push('back');
            // A browser reports going back a moment later
            setTimeout(() => history.notify(), 0);
        },
        notify() {
            for (const listener of listeners) listener({ location: history.location });
        },
        listen(listener: Listener) {
            listeners.push(listener);
            return () => {
                listeners.splice(listeners.indexOf(listener), 1);
            };
        }
    };
    return { fakeHistory: history };
});

vi.mock('RootAppRouter', () => ({ history: fakeHistory }));
vi.mock('../backdrop/backdrop', () => ({ setBackdropTransparency: vi.fn() }));
vi.mock('../../lib/globalize', () => ({ default: { translate: (key: string) => key } }));
vi.mock('../itemHelper', () => ({ default: {} }));
vi.mock('../loading/loading', () => ({ default: { show: vi.fn(), hide: vi.fn() } }));
vi.mock('../alert', () => ({ default: vi.fn() }));
vi.mock('components/layoutManager', () => ({ default: {} }));
vi.mock('hooks/useItem', () => ({ getItemQuery: vi.fn() }));
vi.mock('lib/khylo-apiclient', () => ({ ServerConnections: {} }));
vi.mock('utils/query/queryClient', () => ({ queryClient: {} }));

const reactPageShown = () => document.dispatchEvent(new CustomEvent(PAGE_SHOWN_EVENT));
const oldPageShown = () => document.dispatchEvent(new CustomEvent('viewshow'));

describe('moving between pages', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        appRouter.forgetPendingMove();
        fakeHistory.moves = [];
        fakeHistory.location = { pathname: '/login', search: '' };
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    // The bug: signing in moved an admin to the dashboard, a React page that never said it was shown, and every later
    // move, Sign out included, waited behind it for good
    it('finishes a move to a React page once the page says it is shown', async () => {
        void appRouter.show('/dashboard');
        await vi.advanceTimersByTimeAsync(0);
        reactPageShown();

        void appRouter.show('/login');
        await vi.advanceTimersByTimeAsync(0);

        expect(fakeHistory.moves).toEqual([ '/dashboard', '/login' ]);
    });

    it('still finishes a move to an old page when it sends viewshow', async () => {
        void appRouter.show('/mypreferencesmenu');
        await vi.advanceTimersByTimeAsync(0);
        oldPageShown();

        void appRouter.show('/home');
        await vi.advanceTimersByTimeAsync(0);

        expect(fakeHistory.moves).toEqual([ '/mypreferencesmenu', '/home' ]);
    });

    it('waits at most 5 seconds for a page that never says it is shown', async () => {
        void appRouter.show('/broken');
        await vi.advanceTimersByTimeAsync(0);

        void appRouter.show('/login');
        await vi.advanceTimersByTimeAsync(4900);
        expect(fakeHistory.moves).toEqual([ '/broken' ]);

        await vi.advanceTimersByTimeAsync(200);
        expect(fakeHistory.moves).toEqual([ '/broken', '/login' ]);
    });

    it('lets Sign out go at once, whatever is still waiting', async () => {
        void appRouter.show('/broken');
        await vi.advanceTimersByTimeAsync(0);

        appRouter.forgetPendingMove();
        void appRouter.show('/login');
        await vi.advanceTimersByTimeAsync(0);

        expect(fakeHistory.moves).toEqual([ '/broken', '/login' ]);
    });

    it('keeps two moves started together in order', async () => {
        void appRouter.show('/first');
        void appRouter.show('/second');
        await vi.advanceTimersByTimeAsync(0);
        expect(fakeHistory.moves).toEqual([ '/first' ]);

        reactPageShown();
        await vi.advanceTimersByTimeAsync(0);
        expect(fakeHistory.moves).toEqual([ '/first', '/second' ]);
    });

    it('keeps Back behind a move that has just started', async () => {
        void appRouter.show('/first');
        void appRouter.back();
        await vi.advanceTimersByTimeAsync(0);
        expect(fakeHistory.moves).toEqual([ '/first' ]);

        reactPageShown();
        await vi.advanceTimersByTimeAsync(0);
        expect(fakeHistory.moves).toEqual([ '/first', 'back' ]);
    });

    it('lets alerts and confirmations wait for a move, but not for good', async () => {
        void appRouter.show('/broken');
        await vi.advanceTimersByTimeAsync(0);

        let ready = false;
        void appRouter.ready().then(() => {
            ready = true;
        });
        await vi.advanceTimersByTimeAsync(4900);
        expect(ready).toBe(false);

        await vi.advanceTimersByTimeAsync(200);
        expect(ready).toBe(true);
    });
});
