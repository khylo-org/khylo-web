import { describe, expect, it, vi } from 'vitest';

import { createExpiredPieceRecovery } from './expiredLivePiece';

const missing = { details: 'fragLoadError', fatal: true, response: { code: 404 } };

const setUp = (live = true) => {
    const hls = { latestLevelDetails: { live }, liveSyncPosition: 2700, startLoad: vi.fn() };
    const video = { currentTime: 10 };
    return { hls, video, recovery: createExpiredPieceRecovery(hls, video) };
};

describe('createExpiredPieceRecovery', () => {
    it('carries on from the live edge when a removed piece is asked for', () => {
        const { hls, video, recovery } = setUp();

        expect(recovery.handle(missing)).toBe(true);
        expect(hls.startLoad).toHaveBeenCalled();
        expect(video.currentTime).toBe(2700);
    });

    it('leaves films, other errors and other answers alone', () => {
        expect(setUp(false).recovery.handle(missing)).toBe(false);
        expect(setUp().recovery.handle({ ...missing, details: 'levelLoadError' })).toBe(false);
        expect(setUp().recovery.handle({ ...missing, response: { code: 500 } })).toBe(false);
    });

    it('gives up after several in a row, and starts counting again once a piece arrives', () => {
        const { recovery } = setUp();
        for (let i = 0; i < 5; i++) expect(recovery.handle(missing)).toBe(true);
        expect(recovery.handle(missing)).toBe(false);

        recovery.loaded();
        expect(recovery.handle(missing)).toBe(true);
    });
});
