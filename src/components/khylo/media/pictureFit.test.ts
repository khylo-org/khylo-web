import { describe, expect, it } from 'vitest';

import { shouldShowWhole } from './pictureFit';

describe('shouldShowWhole', () => {
    it('shows a wide still in a poster frame, and a poster in a wide frame, whole', () => {
        expect(shouldShowWhole(1920, 1080, 200, 300)).toBe(true);
        expect(shouldShowWhole(1000, 1500, 320, 180)).toBe(true);
    });

    it('fills the frame when the shapes are close', () => {
        expect(shouldShowWhole(1000, 1500, 200, 300)).toBe(false);
        expect(shouldShowWhole(1000, 1426, 200, 300)).toBe(false);
        expect(shouldShowWhole(1920, 800, 320, 180)).toBe(true);
        expect(shouldShowWhole(1920, 1040, 320, 180)).toBe(false);
    });

    it('fills the frame when a size is not known', () => {
        expect(shouldShowWhole(0, 0, 200, 300)).toBe(false);
        expect(shouldShowWhole(1920, 1080, 0, 0)).toBe(false);
    });
});
