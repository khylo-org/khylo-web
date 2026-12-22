import { useEffect } from 'react';
import { OutboundWebSocketMessageType } from '@khylo/sdk/lib/websocket';

import { useApi } from 'hooks/useApi';
import { queryClient } from 'utils/query/queryClient';

// The lists that show the libraries, or what is in them. A library someone adds, renames or removes, and new media, must
// show up in a page that is already open without a reload (the owner's rule, see Internal/AUTO_REFRESH.md).
const LIBRARY_QUERY_KEYS = new Set([
    // The sidebar's and the search list's libraries
    'KhyloUserLibraries',
    // Home: the feature, Continue watching, Next up, favorites, Recently added, and "New in" each library
    'KhyloHome',
    // What's on Khylo TV (it also asks by itself every 30 seconds)
    'KhyloTvNow',
    // Khylo TV's and Live TV's channels, and recordings
    'KhyloLiveGuide',
    'KhyloLiveTvChannels',
    'KhyloLiveTvRecordings',
    // Watchlist and History
    'KhyloWatchlist',
    'KhyloHistory',
    'KhyloLibraryInfo',
    // The open library's grid
    'KhyloLibraryAllItems',
    // A photo library's pictures
    'KhyloPhotoLibraryInfo',
    'KhyloPhotoLibraryPhotos',
    // The collections beside a movie library
    'KhyloLibraryCollections',
    // A show's seasons and episodes, when a new one lands
    'KhyloSeriesSeasons',
    'KhyloSeriesNextUp',
    'KhyloSeasonEpisodes',
    'KhyloCollectionChildren',
    // Music: the library tabs, Listen Now's shelves, playlists, album and artist pages
    'KhyloMusicAlbums',
    'KhyloMusicArtists',
    'KhyloMusicSongs',
    'KhyloMusicGroupSongs',
    'KhyloMusicRecentlyPlayed',
    'KhyloMusicPlaylists',
    'KhyloPlaylistSongs',
    'KhyloArtistDetails',
    'KhyloArtistAlbums',
    'KhyloArtistAppearsOn',
    'KhyloArtistTopTracks',
    'KhyloMoreByArtist'
]);

// Asked again this often while the page is in front, whatever the server pushed: a library that is new and still empty sends
// nothing, and a dropped connection sends nothing either.
const RECHECK_MS = 90_000;
// A scan sends a burst of changes: one refresh for all of them
const SETTLE_MS = 3_000;

interface QuietList extends HTMLElement {
    notifyRefreshNeeded?: (isInForeground: boolean) => void;
}

const isLibraryQuery = (key: readonly unknown[]) =>
    LIBRARY_QUERY_KEYS.has(String(key[0])) || (key[0] === 'User' && key[2] === 'Views');

// Marks those lists out of date: the ones on screen load again in the background (what is shown stays until the answer
// arrives, so nothing flashes or jumps), the others load next time they are opened.
export const refreshLibraries = () => {
    // The older list pages (a genre, a studio, a plain folder) keep their own list. Not while titles are being selected in one.
    if (!document.querySelector('.itemSelectionPanel')) {
        for (const list of document.querySelectorAll<QuietList>('.itemsContainer[data-quietrefresh]')) {
            list.notifyRefreshNeeded?.(true);
        }
    }

    return queryClient.invalidateQueries({
        predicate: query => isLibraryQuery(query.queryKey)
    });
};

/**
 * Keeps the libraries and what is in them current in a page that stays open. The server pushes `LibraryChanged` (media added,
 * removed or updated) and `UserDataChanged` (watched, favorites, progress from another screen); on top of that everything is
 * asked again every 90 seconds and whenever the tab comes back to the front.
 */
export const useLibraryAutoRefresh = () => {
    const { api, user } = useApi();
    const userId = user?.Id;

    useEffect(() => {
        if (!api || !userId) return;

        let settle: number | undefined;
        const onPush = () => {
            if (settle !== undefined) return;
            settle = window.setTimeout(() => {
                settle = undefined;
                void refreshLibraries();
            }, SETTLE_MS);
        };
        const unsubscribe = api.subscribe([
            OutboundWebSocketMessageType.LibraryChanged,
            OutboundWebSocketMessageType.UserDataChanged
        ], onPush);

        const onReturn = () => {
            if (!document.hidden) void refreshLibraries();
        };
        const timer = window.setInterval(onReturn, RECHECK_MS);
        document.addEventListener('visibilitychange', onReturn);
        window.addEventListener('focus', onReturn);

        return () => {
            unsubscribe?.();
            window.clearInterval(timer);
            if (settle !== undefined) window.clearTimeout(settle);
            document.removeEventListener('visibilitychange', onReturn);
            window.removeEventListener('focus', onReturn);
        };
    }, [ api, userId ]);
};
