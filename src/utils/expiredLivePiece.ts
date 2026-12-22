/** The parts of hls.js this needs. */
interface LiveHls {
    latestLevelDetails: { live: boolean } | null;
    liveSyncPosition: number | null;
    startLoad: () => void;
}

interface HlsError {
    details?: string;
    fatal?: boolean;
    response?: { code?: number };
}

/** After this many missing pieces in a row something else is wrong, and the player should say so. */
const MAX_IN_A_ROW = 5;

/**
 * The server keeps only the last 45 minutes of a live channel. A player coming back after a long pause can ask for
 * a piece just after it was removed: that isn't the end of the stream, so carry on from the live edge.
 */
export const createExpiredPieceRecovery = (hls: LiveHls, video: { currentTime: number }) => {
    let inARow = 0;

    return {
        /** A piece arrived. */
        loaded: () => {
            inARow = 0;
        },
        /** Returns true when the error was a removed piece and has been dealt with. */
        handle: (error: HlsError): boolean => {
            if (error.details !== 'fragLoadError' || error.response?.code !== 404 || !hls.latestLevelDetails?.live) return false;
            if (++inARow > MAX_IN_A_ROW) return false;

            if (error.fatal) {
                hls.startLoad();
                if (hls.liveSyncPosition) video.currentTime = hls.liveSyncPosition;
            }

            return true;
        }
    };
};
