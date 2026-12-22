import { ServerConnections } from 'lib/khylo-apiclient';

import { describeProblem, withTimeLimit } from './setupStep';

/**
 * First-run setup signs in as the admin it just created, so the Khylo steps after the basics (profiles,
 * importing history, Live TV, signing in devices) can set things up for real. When the admin only manages
 * the server, setup also signs in as the account made for watching, which owns the home. Kept in memory
 * only, for this setup session.
 */
export const serverBase = () => (ServerConnections.currentApiClient()?.serverAddress() ?? '').replace(/\/$/, '');

const QUICK_LIMIT = 30000;
/** Looking for hardware or tuners, a big channel list and opening folders on another computer all take a while. */
const SLOW_LIMIT = 180000;
const SLOW_PATHS = /^\/(LiveTv|Khylo\/Import|Khylo\/Setup\/Hardware|Library\/VirtualFolders)/;

/** A request that always ends: with an answer, or with a sentence that says what went wrong. */
const ask = async (path: string, init: RequestInit): Promise<Response> => {
    try {
        return await withTimeLimit(fetch(`${serverBase()}${path}`, init), SLOW_PATHS.test(path) ? SLOW_LIMIT : QUICK_LIMIT);
    } catch (e) {
        throw new Error(await describeProblem(e));
    }
};

function setupSignIn(deviceId: string) {
    let credentials: { username: string; password: string } | null = null;
    let token: string | null = null;

    // Each account gets its own device id, so signing in as one never signs the other out
    const client = `MediaBrowser Client="Khylo Setup", Device="Web", DeviceId="${deviceId}", Version="1.0"`;

    const signIn = async (): Promise<string> => {
        if (token) return token;
        if (!credentials) throw new Error('Sign in first.');

        const response = await ask('/Users/AuthenticateByName', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: client },
            body: JSON.stringify({ Username: credentials.username, Pw: credentials.password })
        });
        if (!response.ok) throw new Error('Couldn\'t sign in with that username and password.');
        const result = await response.json() as { AccessToken: string };
        token = result.AccessToken;
        return token;
    };

    const authorization = async () => `${client}, Token="${await signIn()}"`;

    return {
        remember(username: string, password: string) {
            credentials = { username, password };
            token = null;
        },
        known: () => credentials !== null || token !== null,
        signIn,
        authorization,
        /** Calls the server as this account; resolves to the parsed JSON (or null for empty answers). */
        async request<T = unknown>(method: string, path: string, body?: unknown): Promise<T> {
            const response = await ask(path, {
                method,
                headers: {
                    Authorization: await authorization(),
                    ...(body === undefined ? {} : { 'Content-Type': 'application/json' })
                },
                body: body === undefined ? undefined : JSON.stringify(body)
            });
            if (!response.ok) {
                const text = await response.text().catch(() => '');
                const problem = text && text.length < 300 ? text.replace(/^"|"$/g, '') : `The server answered ${response.status}.`;
                throw Object.assign(new Error(problem), { status: response.status });
            }
            const text = await response.text();
            return (text ? JSON.parse(text) : null) as T;
        }
    };
}

const admin = setupSignIn('khylo-setup');
const watcher = setupSignIn('khylo-setup-watcher');
let watcherName: string | null = null;

/** Remembers the admin account typed on the "Tell us about yourself" step. */
export const rememberAdmin = (username: string, password: string) => admin.remember(username, password);

/** Whether setup knows the admin's sign-in (false after a page reload). */
export const hasAdmin = () => admin.known();

/** Signs in with a username and password typed on a setup step (after a reload). */
export async function signInWith(username: string, password: string) {
    admin.remember(username, password);
    await admin.signIn();
}

/** Calls the server as the admin. */
export const setupRequest = <T = unknown>(method: string, path: string, body?: unknown) => admin.request<T>(method, path, body);

/** Signs in as the account made for watching, when the admin only manages the server. */
export async function signInWatcher(username: string, password: string) {
    watcher.remember(username, password);
    await watcher.signIn();
    watcherName = username;
}

/** The watching account's name, when setup has one that isn't the admin. */
export const getWatcherName = () => watcherName;

/** Whether setup still knows the watching account's sign-in (false after a page reload). */
export const hasWatcher = () => watcher.known();

/*
 * What this setup session has done, for coming back to a step: the server holds the settings themselves, but a
 * few choices look the same as "never chosen" (no graphics hardware is also the default), and some results live
 * nowhere else (how many devices were signed in here).
 */
const savedSteps = new Set<string>();
let devicesSignedIn = 0;

/** Notes that a step was saved in this setup session. */
export const markSaved = (step: string) => {
    savedSteps.add(step);
};

/** Whether a step was saved in this setup session. */
export const wasSaved = (step: string) => savedSteps.has(step);

/** How many devices were signed in from setup. */
export const getDevicesSignedIn = () => devicesSignedIn;

/** Counts one more device signed in from setup. */
export const addDeviceSignedIn = () => {
    devicesSignedIn += 1;
    return devicesSignedIn;
};

/** Calls the server as the watching account. */
export const watcherRequest = <T = unknown>(method: string, path: string, body?: unknown) => watcher.request<T>(method, path, body);

/** Uploads a file as the admin (a program guide from this computer); resolves to the parsed JSON answer. */
export async function setupUpload<T = unknown>(path: string, file: File): Promise<T> {
    const body = new FormData();
    body.append('file', file);
    const response = await ask(path, {
        method: 'POST',
        headers: { Authorization: await admin.authorization() },
        body
    });
    if (!response.ok) {
        const text = await response.text().catch(() => '');
        throw new Error(text && text.length < 300 ? text.replace(/^"|"$/g, '') : `The server answered ${response.status}.`);
    }
    return await response.json() as T;
}
