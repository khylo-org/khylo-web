import { describe, expect, it } from 'vitest';

import { shownChannelNumber } from './channelNumber';

describe('shownChannelNumber', () => {
    it('shows real channel numbers', () => {
        expect([ '7', '1204', '4.1', ' 84.0 ', 205 ].map(shownChannelNumber)).toEqual([ '7', '1204', '4.1', '84.0', '205' ]);
    });

    it('hides a stream id, a name and nothing at all', () => {
        expect([ '339245', 'wisc.us', '', null, undefined ].map(shownChannelNumber)).toEqual([ '', '', '', '', '' ]);
    });
});
