import { appRouter } from 'components/router/appRouter';

/**
 * The file hls.js unpacks video and music in, away from the page, so the picture stays smooth. The library's own way of
 * starting that worker (turning its code back into text) breaks once the production build has shortened the code, so the
 * file ships on its own. The version makes a browser fetch it again when the library is updated.
 */
export const hlsWorkerPath = (version: string) => `${appRouter.baseUrl()}/libraries/hls.worker.js?v=${version}`;
