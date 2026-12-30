// Every place the sidebar and the search list can take you to, in one spot so the two never disagree.
import React, { useMemo, type ReactElement } from 'react';
import type { Location } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';

import HomeOutlined from '@mui/icons-material/HomeOutlined';
import MovieCreationOutlined from '@mui/icons-material/MovieCreationOutlined';
import TvOutlined from '@mui/icons-material/TvOutlined';
import HeadphonesOutlined from '@mui/icons-material/HeadphonesOutlined';
import ImageOutlined from '@mui/icons-material/ImageOutlined';
import PlayCircleOutline from '@mui/icons-material/PlayCircleOutline';
import BookmarkBorderOutlined from '@mui/icons-material/BookmarkBorderOutlined';
import QueueMusicOutlined from '@mui/icons-material/QueueMusicOutlined';
import FolderSpecialOutlined from '@mui/icons-material/FolderSpecialOutlined';
import HistoryOutlined from '@mui/icons-material/HistoryOutlined';
import AlbumOutlined from '@mui/icons-material/AlbumOutlined';
import PodcastsOutlined from '@mui/icons-material/PodcastsOutlined';
import LibraryMusicOutlined from '@mui/icons-material/LibraryMusicOutlined';
import VideoLibraryOutlined from '@mui/icons-material/VideoLibraryOutlined';
import LiveTvOutlined from '@mui/icons-material/LiveTvOutlined';
import SettingsInputAntennaOutlined from '@mui/icons-material/SettingsInputAntennaOutlined';

import type { BaseItemDto } from '@khylo/sdk/lib/generated-client/models/base-item-dto';
import { getUserViewApi } from '@khylo/sdk/lib/utils/api/user-view-api';
import { useApi } from 'hooks/useApi';
import { useLiveChannelsEnabled } from 'components/khylo/live/useLiveChannelsEnabled';

export interface Place {
    id: string;
    label: string;
    path: string;
    icon: ReactElement;
}

export const MY_STUFF: Place[] = [
    { id: 'continue', label: 'Continue', path: '/home?tab=continue', icon: <PlayCircleOutline /> },
    { id: 'watchlist', label: 'Watchlist', path: '/home?tab=watchlist', icon: <BookmarkBorderOutlined /> },
    { id: 'playlists', label: 'Playlists', path: '/playlists', icon: <QueueMusicOutlined /> },
    { id: 'collections', label: 'Collections', path: '/boxsets', icon: <FolderSpecialOutlined /> },
    { id: 'history', label: 'History', path: '/home?tab=history', icon: <HistoryOutlined /> }
];

const ICONS_BY_NAME: [ string[], ReactElement ][] = [
    [ [ 'audiobook' ], <HeadphonesOutlined key='audiobook' /> ],
    [ [ 'podcast' ], <PodcastsOutlined key='podcast' /> ],
    [ [ 'dvd' ], <AlbumOutlined key='dvd' /> ],
    [ [ 'music video' ], <LibraryMusicOutlined key='musicvideo' /> ],
    [ [ 'photo', 'raw' ], <ImageOutlined key='photo' /> ],
    [ [ 'home video' ], <VideoLibraryOutlined key='homevideo' /> ]
];

const ICONS_BY_TYPE: Record<string, ReactElement> = {
    movies: <MovieCreationOutlined />,
    tvshows: <TvOutlined />,
    music: <HeadphonesOutlined />,
    // A Books library is only here for its audiobooks (see utils/khylo-apiclient/withoutBooks)
    books: <HeadphonesOutlined />,
    audiobooks: <HeadphonesOutlined />,
    homevideos: <VideoLibraryOutlined />,
    photos: <ImageOutlined />,
    musicvideos: <LibraryMusicOutlined />
};

const libraryIcon = (view: BaseItemDto): ReactElement => {
    const name = (view.Name || '').toLowerCase();
    const named = ICONS_BY_NAME.find(([ words ]) => words.some(w => name.includes(w)));
    return named?.[1] ?? ICONS_BY_TYPE[view.CollectionType?.toLowerCase() ?? ''] ?? <FolderSpecialOutlined />;
};

const ROUTES_BY_TYPE: Record<string, string> = {
    movies: '/movies',
    tvshows: '/tv',
    music: '/music',
    books: '/books',
    audiobooks: '/books',
    boxsets: '/boxsets',
    homevideos: '/homevideos',
    photos: '/photos',
    musicvideos: '/musicvideos'
};

export const getLibraryRoute = (view: BaseItemDto): string => {
    const type = view.CollectionType?.toLowerCase() ?? '';
    if (type === 'livetv') return '/livetv';
    const route = (view.Name || '').toLowerCase().includes('audiobook') ? '/books' : ROUTES_BY_TYPE[type] ?? '/mixed';
    return `${route}?topParentId=${view.Id}`;
};

/** The libraries this profile can open. Kept current by useLibraryAutoRefresh, so a new library shows up by itself. */
export const useUserLibraries = () => {
    const { api, user } = useApi();
    const userId = user?.Id;
    return useQuery({
        queryKey: [ 'KhyloUserLibraries', userId ],
        queryFn: async () => {
            const res = await getUserViewApi(api!).getUserViews({ userId });
            return res.data.Items || [];
        },
        enabled: Boolean(api && userId)
    });
};

/** Home, Khylo TV and Live TV, then every library by name. */
export const usePlaces = (): { main: Place[]; libraries: Place[] } => {
    const isKhyloTvOn = useLiveChannelsEnabled();
    const { data: views } = useUserLibraries();

    return useMemo(() => {
        const main: Place[] = [ { id: 'home', label: 'Home', path: '/home', icon: <HomeOutlined /> } ];
        // Hidden only once the server says it's off, so the link doesn't flicker in on load
        if (isKhyloTvOn !== false) main.push({ id: 'live', label: 'Khylo TV', path: '/live', icon: <LiveTvOutlined /> });

        const libraries: Place[] = [];
        for (const view of views ?? []) {
            const type = view.CollectionType?.toLowerCase();
            // Playlists and Collections have their own lines under My stuff (listed here too, Collections showed twice)
            if (!view.Id || !view.Name || type === 'playlists' || type === 'boxsets') continue;
            if (type === 'livetv') {
                main.push({ id: 'livetv', label: view.Name, path: '/livetv', icon: <SettingsInputAntennaOutlined /> });
            } else {
                libraries.push({ id: `lib-${view.Id}`, label: view.Name, path: getLibraryRoute(view), icon: libraryIcon(view) });
            }
        }
        return { main, libraries };
    }, [ views, isKhyloTvOn ]);
};

/** Is this place the page you're on? */
export const isPlaceActive = (place: Place, location: Location): boolean => {
    const params = new URLSearchParams(location.search);

    if (place.path.startsWith('/home')) {
        if (location.pathname !== '/home') return false;
        const wanted = new URLSearchParams(place.path.split('?')[1]).get('tab');
        const open = location.hash === '#history' ? 'history' : params.get('tab');
        return (open === '1' ? 'watchlist' : open) === wanted;
    }

    const [ pathname, search ] = place.path.split('?');
    if (location.pathname !== pathname) return false;
    // A My stuff line belongs to no one library: it's lit on its page whichever library opened it (/boxsets?topParentId=…)
    const wanted = new URLSearchParams(search).get('topParentId');
    return wanted === null || wanted === params.get('topParentId');
};
