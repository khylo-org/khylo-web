import { MediaError } from 'types/mediaError';

const MEDIA_ERRORS = new Set<string>(Object.values(MediaError));

/**
 * Maps a failed play to a {@link MediaError}: a DOMException from the browser, or the {@link MediaError} the stream
 * helpers reject with (SERVER_ERROR when the server refused the stream), which is kept as it is.
 *
 * @see https://developer.mozilla.org/en-US/docs/Web/API/DOMException#error_names
 */
export function getMediaError(e?: unknown): MediaError {
    if (typeof e === 'string' && MEDIA_ERRORS.has(e)) return e as MediaError;
    if ((e as DOMException | undefined)?.name === 'NotSupportedError') return MediaError.MEDIA_NOT_SUPPORTED;
    return MediaError.PLAYER_ERROR;
}
