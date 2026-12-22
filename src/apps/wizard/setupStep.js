import './setupStep.scss';
import loading from 'components/loading/loading';

/** How long a setup step waits for the server. Saving a setting takes well under a second on a healthy one. */
export const STEP_TIME_LIMIT = 20000;

const NO_ANSWER = 'Khylo didn’t answer in time. Check that it’s still running on the computer you installed it on.';
const NO_CONNECTION = 'This page can’t reach Khylo. Check that it’s still running on the computer you installed it on.';

/** Settles with the work, or fails once the time is up, so a page never waits forever. */
export function withTimeLimit(work, limit = STEP_TIME_LIMIT) {
    let timer;
    const expired = new Promise((_resolve, reject) => {
        timer = setTimeout(() => reject(new Error(NO_ANSWER)), limit);
    });
    return Promise.race([work, expired]).finally(() => clearTimeout(timer));
}

/** What went wrong, in words for the person setting up. */
export async function describeProblem(error) {
    if (typeof error?.status === 'number') {
        const text = typeof error.text === 'function' ? await error.text().catch(() => '') : '';
        const message = text.replace(/^"|"$/g, '').trim();
        // The server's own sentence when it has one; never a web page or a stack of code
        if (error.status < 500 && message && message.length < 300 && !/[<{]/.test(message)) return message;
        return `Khylo couldn’t do this (the server answered ${error.status}).`;
    }
    if (error?.message === NO_ANSWER) return NO_ANSWER;
    // A failed connection is a TypeError in every browser
    if (!error || error instanceof TypeError) return NO_CONNECTION;
    return 'Something went wrong on this page.';
}

function problemBox(view) {
    let box = view.querySelector('.khyloStepProblem');
    if (!box) {
        box = document.createElement('div');
        box.className = 'khyloStepProblem hide';
        box.setAttribute('role', 'alert');

        const text = document.createElement('p');
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = 'Try again';
        box.append(text, button);

        const buttons = view.querySelector('.wizardNavigation');
        buttons.parentNode.insertBefore(box, buttons);
    }
    return box;
}

export function clearProblem(view) {
    view.querySelector('.khyloStepProblem')?.classList.add('hide');
}

const latest = new WeakMap();

/**
 * Runs one piece of a setup step: shows the spinner, always takes it away again, and on any failure (an error, no
 * connection, no answer) says what happened with a Try again button. Only the newest run on a page counts, so an
 * answer that turns up late can't move the page on twice.
 * @param {HTMLElement} view The setup page.
 * @param {() => Promise<any>} work What to do.
 * @param {(result: any) => void} [done] What to do with the result.
 */
export async function runStep(view, work, done) {
    const run = {};
    latest.set(view, run);
    clearProblem(view);
    loading.show();

    try {
        const result = await withTimeLimit(Promise.resolve().then(work));
        if (latest.get(view) !== run) return;
        loading.hide();
        done?.(result);
    } catch (error) {
        if (latest.get(view) !== run) return;
        console.error('[Setup] step failed', error);
        const message = await describeProblem(error);
        if (latest.get(view) !== run) return;
        loading.hide();

        const box = problemBox(view);
        box.querySelector('p').textContent = message;
        box.querySelector('button').onclick = () => {
            void runStep(view, work, done);
        };
        box.classList.remove('hide');
    }
}

/** Forgets what a page was waiting for, when it is left. */
export function leaveStep(view) {
    if (latest.delete(view)) loading.hide();
}
