import type { MediaSourceInfo } from '@khylo/sdk/lib/generated-client/models/media-source-info';
import { MediaProtocol } from '@khylo/sdk/lib/generated-client/models/media-protocol';
import { MediaStreamType } from '@khylo/sdk/lib/generated-client/models/media-stream-type';
import { VideoType } from '@khylo/sdk/lib/generated-client/models/video-type';

/** The bits of the player's stream info this looks at. */
interface StreamInfoLike {
    mediaType?: string;
    mediaSource?: MediaSourceInfo;
}

/**
 * Whether a file that failed to play is most likely damaged: a file on the server itself (not live TV, not a stream
 * from somewhere else, not a disc) in which the server found no picture, or for a song no sound, when it read it.
 * Then the person is told the file may be damaged instead of being shown a player error they can't act on.
 */
export function isProbablyDamagedFile(streamInfo?: StreamInfoLike): boolean {
    const mediaSource = streamInfo?.mediaSource;
    if (!mediaSource || mediaSource.Protocol !== MediaProtocol.File || mediaSource.IsInfiniteStream || mediaSource.IsRemote) {
        return false;
    }

    // Disc folders and images are read differently, and an empty list there means nothing
    if (mediaSource.VideoType && mediaSource.VideoType !== VideoType.VideoFile) return false;

    const wanted = streamInfo?.mediaType === 'Audio' ? MediaStreamType.Audio : MediaStreamType.Video;
    return !(mediaSource.MediaStreams ?? []).some(stream => stream.Type === wanted);
}
