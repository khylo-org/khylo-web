import { type Api, Jellyfin as SdkClient } from '@khylo/sdk';
import { OutboundWebSocketMessageType } from '@khylo/sdk/lib/websocket';
import type { ApiClient } from 'khylo-apiclient';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { updateApiClientSdk } from './compat';

vi.mock('../../lib/globalize', () => ({ getLanguages: () => [ 'en-US' ] }));

/** Stands in for the browser's WebSocket, so the test sees every connection the real SDK opens */
class FakeSocket {
    static readonly CONNECTING = 0;
    static readonly OPEN = 1;
    static readonly CLOSING = 2;
    static readonly CLOSED = 3;
    static readonly made: FakeSocket[] = [];

    readyState = FakeSocket.CONNECTING;
    private readonly listeners: Record<string, Array<() => void>> = {};

    constructor(readonly url: string) {
        FakeSocket.made.push(this);
    }

    addEventListener(type: string, listener: () => void) {
        const listeners = this.listeners[type] ?? [];
        listeners.push(listener);
        this.listeners[type] = listeners;
    }

    send() { /* nothing to send to */ }

    open() {
        this.readyState = FakeSocket.OPEN;
        for (const listener of this.listeners.open ?? []) listener();
    }

    close() {
        if (this.readyState === FakeSocket.CLOSED) return;
        this.readyState = FakeSocket.CLOSED;
        setTimeout(() => {
            for (const listener of this.listeners.close ?? []) listener();
        }, 0);
    }
}

const TEN_MINUTES = 10 * 60 * 1000;

/** The parts of the old api client that the SDK is kept in step with */
const makeClient = (firstAddress: string) => {
    let address = firstAddress;
    let token: string | null = null;
    const client = {
        serverAddress: () => address,
        accessToken: () => token,
        appName: () => 'Khylo Web',
        appVersion: () => '1',
        deviceName: () => 'Test browser',
        deviceId: () => 'device-1',
        _sdk: undefined as Api | undefined
    };
    client._sdk = new SdkClient({
        clientInfo: { name: 'Khylo Web', version: '1' },
        deviceInfo: { name: 'Test browser', id: 'device-1' }
    }).createApi(address, '');
    // Pages listen for library changes from the start, before anyone has signed in
    client._sdk.subscribe([ OutboundWebSocketMessageType.LibraryChanged ], () => undefined);

    return {
        client: client as unknown as ApiClient,
        moveTo: (to: string) => { address = to; },
        signIn: (to: string) => { token = to; },
        signOut: () => { token = null; }
    };
};

describe('the live connection to the server', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        FakeSocket.made.length = 0;
        vi.stubGlobal('WebSocket', FakeSocket);
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllGlobals();
    });

    it('opens only once someone signs in, and closes for good on sign-out', () => {
        const { client, signIn, signOut } = makeClient('http://khylo.test:8096');

        // The sign-in page connects to the server with no one signed in: no connection, also later
        updateApiClientSdk(client);
        vi.advanceTimersByTime(TEN_MINUTES);
        expect(FakeSocket.made).toHaveLength(0);

        signIn('token-1');
        updateApiClientSdk(client);
        expect(FakeSocket.made).toHaveLength(1);
        expect(new URL(FakeSocket.made[0].url).searchParams.get('ApiKey')).toBe('token-1');
        FakeSocket.made[0].open();

        signOut();
        updateApiClientSdk(client);
        vi.advanceTimersByTime(TEN_MINUTES);
        expect(FakeSocket.made[0].readyState).toBe(FakeSocket.CLOSED);
        expect(FakeSocket.made).toHaveLength(1);
    });

    it('stays closed when the address changes while no one is signed in', () => {
        const { client, moveTo } = makeClient('http://khylo.test:8096');

        moveTo('https://khylo.example.com');
        updateApiClientSdk(client);
        vi.advanceTimersByTime(TEN_MINUTES);

        expect(FakeSocket.made.length).toBeLessThanOrEqual(1);
        expect(FakeSocket.made.every(socket => socket.readyState === FakeSocket.CLOSED)).toBe(true);
        // Requests made from the sign-in page still go to the new address
        expect(client._sdk?.basePath).toBe('https://khylo.example.com');
    });
});
