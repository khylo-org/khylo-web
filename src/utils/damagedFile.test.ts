import { describe, expect, it } from 'vitest';

import type { MediaSourceInfo } from '@khylo/sdk/lib/generated-client/models/media-source-info';

import { isProbablyDamagedFile } from './damagedFile';
import { getMediaError } from './mediaError';
import { MediaError } from 'types/mediaError';

const source = (extra: Partial<MediaSourceInfo> = {}): MediaSourceInfo => ({
    Protocol: 'File',
    VideoType: 'VideoFile',
    IsInfiniteStream: false,
    IsRemote: false,
    MediaStreams: [],
    ...extra
});

describe('isProbablyDamagedFile', () => {
    it('is a film on the server in which no picture was found', () => {
        expect(isProbablyDamagedFile({ mediaType: 'Video', mediaSource: source() })).toBe(true);
        expect(isProbablyDamagedFile({ mediaType: 'Video', mediaSource: source({ MediaStreams: [ { Type: 'Audio' } ] }) })).toBe(true);
    });

    it('is not a film with a picture, whatever else went wrong', () => {
        expect(isProbablyDamagedFile({ mediaType: 'Video', mediaSource: source({ MediaStreams: [ { Type: 'Video' } ] }) })).toBe(false);
    });

    it('is not live TV, a stream from elsewhere or a disc', () => {
        expect(isProbablyDamagedFile({ mediaType: 'Video', mediaSource: source({ IsInfiniteStream: true }) })).toBe(false);
        expect(isProbablyDamagedFile({ mediaType: 'Video', mediaSource: source({ Protocol: 'Http' }) })).toBe(false);
        expect(isProbablyDamagedFile({ mediaType: 'Video', mediaSource: source({ IsRemote: true }) })).toBe(false);
        expect(isProbablyDamagedFile({ mediaType: 'Video', mediaSource: source({ VideoType: 'Dvd' }) })).toBe(false);
        expect(isProbablyDamagedFile({ mediaType: 'Video' })).toBe(false);
        expect(isProbablyDamagedFile()).toBe(false);
    });

    it('looks for sound in a song', () => {
        expect(isProbablyDamagedFile({ mediaType: 'Audio', mediaSource: source({ VideoType: undefined }) })).toBe(true);
        expect(isProbablyDamagedFile({ mediaType: 'Audio', mediaSource: source({ VideoType: undefined, MediaStreams: [ { Type: 'Audio' } ] }) })).toBe(false);
    });
});

describe('getMediaError', () => {
    it('keeps the error the stream helpers report', () => {
        // The server refusing the stream used to come out as a "fatal player error"
        expect(getMediaError(MediaError.SERVER_ERROR)).toBe(MediaError.SERVER_ERROR);
        expect(getMediaError(MediaError.NETWORK_ERROR)).toBe(MediaError.NETWORK_ERROR);
    });

    it('reads what the browser says', () => {
        expect(getMediaError(new DOMException('no', 'NotSupportedError'))).toBe(MediaError.MEDIA_NOT_SUPPORTED);
        expect(getMediaError(new DOMException('stopped', 'AbortError'))).toBe(MediaError.PLAYER_ERROR);
        expect(getMediaError()).toBe(MediaError.PLAYER_ERROR);
        expect(getMediaError('something else')).toBe(MediaError.PLAYER_ERROR);
    });
});
