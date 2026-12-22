import { describe, expect, it } from 'vitest';

import { codeApprovalFailure } from './codeApprovalFailure';

describe('codeApprovalFailure', () => {
    it('blames the code only when the server does not know it', () => {
        expect(codeApprovalFailure({ response: { status: 404 } })).toContain('That code didn’t work');
        expect(codeApprovalFailure({ status: 404 })).toContain('That code didn’t work');
    });

    it('says the server is the problem when it is', () => {
        expect(codeApprovalFailure({ response: { status: 500 } })).toContain('the code may be fine');
        expect(codeApprovalFailure(new Error('Network Error'))).toContain('the code may be fine');
        expect(codeApprovalFailure(undefined)).toContain('the code may be fine');
    });

    it('says when codes are off or this profile may not add devices', () => {
        expect(codeApprovalFailure({ response: { status: 401 } })).toContain('turned off');
        expect(codeApprovalFailure({ response: { status: 403 } })).toContain('can’t add devices');
    });
});
