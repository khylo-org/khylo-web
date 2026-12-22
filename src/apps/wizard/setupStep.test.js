import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import loading from 'components/loading/loading';

import { describeProblem, leaveStep, runStep, STEP_TIME_LIMIT } from './setupStep';

const spinning = () => Boolean(document.querySelector('.docspinner--active'));
const problem = view => view.querySelector('.khyloStepProblem:not(.hide)');

describe('runStep', () => {
    let view;

    beforeEach(() => {
        vi.useFakeTimers();
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        view = document.createElement('div');
        view.innerHTML = '<form><div class="wizardNavigation"></div></form>';
        document.body.appendChild(view);
    });

    afterEach(() => {
        loading.hide();
        view.remove();
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it('goes on when the server answers', async () => {
        const done = vi.fn();
        await runStep(view, () => Promise.resolve('saved'), done);
        expect(done).toHaveBeenCalledWith('saved');
        expect(spinning()).toBe(false);
        expect(problem(view)).toBeNull();
    });

    it('stops the spinner and says so when the server never answers', async () => {
        const done = vi.fn();
        const run = runStep(view, () => new Promise(() => undefined), done);
        expect(spinning()).toBe(true);
        await vi.advanceTimersByTimeAsync(STEP_TIME_LIMIT);
        await run;
        expect(spinning()).toBe(false);
        expect(done).not.toHaveBeenCalled();
        expect(problem(view).textContent).toContain('didn’t answer in time');
    });

    it('tries again from the button, and goes on when that works', async () => {
        const done = vi.fn();
        const work = vi.fn().mockRejectedValueOnce(new Response('', { status: 500 })).mockResolvedValueOnce('saved');
        await runStep(view, work, done);
        expect(spinning()).toBe(false);
        expect(problem(view).textContent).toContain('500');

        problem(view).querySelector('button').click();
        await vi.advanceTimersByTimeAsync(0);
        expect(work).toHaveBeenCalledTimes(2);
        expect(done).toHaveBeenCalledTimes(1);
        expect(problem(view)).toBeNull();
    });

    it('moves on once when Next is pressed twice', async () => {
        const done = vi.fn();
        await Promise.all([ runStep(view, () => Promise.resolve(1), done), runStep(view, () => Promise.resolve(2), done) ]);
        expect(done).toHaveBeenCalledTimes(1);
    });

    it('forgets a page that was left', async () => {
        const done = vi.fn();
        let answer;
        const run = runStep(view, () => new Promise(resolve => {
            answer = resolve;
        }), done);
        await vi.advanceTimersByTimeAsync(0);
        leaveStep(view);
        expect(spinning()).toBe(false);
        answer();
        await run;
        expect(done).not.toHaveBeenCalled();
    });
});

describe('describeProblem', () => {
    it('uses the server’s own sentence, but never a web page', async () => {
        expect(await describeProblem(new Response('"Choose a longer password."', { status: 400 }))).toBe('Choose a longer password.');
        expect(await describeProblem(new Response('<html>Bad gateway</html>', { status: 404 }))).toContain('404');
    });

    it('says when the page can’t reach the server', async () => {
        expect(await describeProblem(new TypeError('Failed to fetch'))).toContain('can’t reach Khylo');
    });
});
