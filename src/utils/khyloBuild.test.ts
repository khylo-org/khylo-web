import { describe, expect, it } from 'vitest';

import { isKhyloBuild } from './khyloBuild';

describe('isKhyloBuild', () => {
    it.each(['V26.12.17', 'V27.01.01', 'V26.12.100', 'DEV-V26.12.16.01', 'DEV-V26.10.101'])('takes %s', build => {
        expect(isKhyloBuild(build)).toBe(true);
    });

    it.each(['12.0.0', '10.11.6', 'V', 'DEV', '', undefined, null])('does not take %s', version => {
        expect(isKhyloBuild(version)).toBe(false);
    });
});
