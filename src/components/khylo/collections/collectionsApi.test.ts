import { describe, expect, it } from 'vitest';

import { canManageCollections } from './collectionsApi';

describe('canManageCollections', () => {
    it('is for administrators and people allowed to manage collections', () => {
        expect(canManageCollections({ Policy: { IsAdministrator: true, EnableCollectionManagement: false } } as never)).toBe(true);
        expect(canManageCollections({ Policy: { IsAdministrator: false, EnableCollectionManagement: true } } as never)).toBe(true);
    });

    it('is not for anyone else, or before the account has loaded', () => {
        // New accounts and kids profiles: the server answers 403 to them
        expect(canManageCollections({ Policy: { IsAdministrator: false, EnableCollectionManagement: false } } as never)).toBe(false);
        expect(canManageCollections({} as never)).toBe(false);
        expect(canManageCollections()).toBe(false);
        expect(canManageCollections(null)).toBe(false);
    });
});
