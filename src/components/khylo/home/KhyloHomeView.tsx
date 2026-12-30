import React, { useState, useMemo, useEffect, type FC, type ReactNode } from 'react';
import { useSearchParams, useLocation, useNavigate } from 'react-router-dom';
import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import classNames from 'classnames';

import BookmarkBorderIcon from '@mui/icons-material/BookmarkBorder';
import HistoryIcon from '@mui/icons-material/History';
import PlayCircleOutlineIcon from '@mui/icons-material/PlayCircleOutline';

import { getLibraryApi } from '@khylo/sdk/lib/utils/api/library-api';
import { getShowApi } from '@khylo/sdk/lib/utils/api/show-api';
import type { BaseItemDto } from '@khylo/sdk/lib/generated-client/models/base-item-dto';
import { BaseItemKind } from '@khylo/sdk/lib/generated-client/models/base-item-kind';
import { ItemSortBy } from '@khylo/sdk/lib/generated-client/models/item-sort-by';
import { SortOrder } from '@khylo/sdk/lib/generated-client/models/sort-order';
import { ItemFields } from '@khylo/sdk/lib/generated-client/models/item-fields';

import { useApi } from 'hooks/useApi';
import { KhyloHero, type HeroFeature } from './KhyloHero';
import { KhyloTvNowRow } from './KhyloTvNowRow';
import { KhyloContentRail } from '../media/KhyloContentRail';
import { KhyloMediaCard } from '../media/KhyloMediaCard';
import { KhyloSkeleton } from '../ui/KhyloSkeleton';
import { KhyloButton } from '../ui/KhyloButton';
import { KhyloSegment } from '../ui/KhyloSegment';
import { getLibraryRoute, useUserLibraries } from '../shell/places';
import {
    getHeroImageUrl,
    getHiddenContinueItemIds,
    isEbookMediaItem,
    isAudiobookMediaItem,
    collapseBookParts
} from '../media/mediaUtils';
import './KhyloHomeView.scss';

const HERO_ITEM_FIELDS = [
    ItemFields.PrimaryImageAspectRatio,
    ItemFields.Overview,
    ItemFields.Genres,
    ItemFields.Taglines,
    ItemFields.Width,
    ItemFields.Height,
    ItemFields.ChildCount,
    ItemFields.MediaStreams,
    ItemFields.ParentId,
    ItemFields.Chapters,
    ItemFields.MediaSources
];

// More than this and Home gets long; every library is a click away in the sidebar
const MAX_LIBRARY_ROWS = 4;

type WatchlistFilter = 'all' | 'movies' | 'shows';
type ContinueTab = 'watching' | 'listening';

const CONTINUE_TABS: { id: ContinueTab; label: string }[] = [
    { id: 'watching', label: 'Watching' },
    { id: 'listening', label: 'Listening' }
];

const CONTINUE_EMPTY: Record<ContinueTab, string> = {
    watching: 'Movies and episodes you start show up here, so you can pick up where you left off.',
    listening: 'Audiobooks you start listening to show up here.'
};

const WATCHLIST_FILTERS: { id: WatchlistFilter; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'movies', label: 'Movies' },
    { id: 'shows', label: 'TV shows' }
];

export const KhyloHomeView: FC = () => {
    const { api, user } = useApi();
    const userId = user?.Id;

    const [ searchParams, setSearchParams ] = useSearchParams();
    const location = useLocation();
    const navigate = useNavigate();
    const queryClient = useQueryClient();

    const [ hiddenContinueIds, setHiddenContinueIds ] = useState<Set<string>>(() => getHiddenContinueItemIds());

    useEffect(() => {
        const handleHiddenUpdate = () => {
            setHiddenContinueIds(getHiddenContinueItemIds());
        };
        window.addEventListener('khylo-continue-watching-updated', handleHiddenUpdate);
        return () => {
            window.removeEventListener('khylo-continue-watching-updated', handleHiddenUpdate);
        };
    }, []);

    const [ watchlistFilter, setWatchlistFilter ] = useState<WatchlistFilter>('all');

    // Route states for "My Stuff" sub-destinations
    const isWatchlist = searchParams.get('tab') === '1' || searchParams.get('tab') === 'watchlist';
    const isHistory = searchParams.get('tab') === 'history' || location.hash === '#history';
    const isContinuePage = searchParams.get('tab') === 'continue';
    const continueTab: ContinueTab = CONTINUE_TABS.some(t => t.id === searchParams.get('type'))
        ? searchParams.get('type') as ContinueTab
        : 'watching';

    // Old "#continue" links now open the Continue page
    useEffect(() => {
        if (location.hash === '#continue') {
            navigate('/home?tab=continue', { replace: true });
        }
    }, [location.hash, navigate]);

    // 1. Continue Watching / Resume Items (Home)
    const { data: resumeData, isLoading: isResumeLoading } = useQuery({
        queryKey: ['KhyloHome', 'Resume', userId],
        queryFn: async () => {
            if (!api || !userId) return [];
            const res = await getLibraryApi(api).getResumeItems({
                userId,
                limit: 50,
                fields: HERO_ITEM_FIELDS
            });
            return res.data.Items || [];
        },
        // Always re-check on visit: progress may have changed here or on another device
        staleTime: 0,
        enabled: Boolean(api && userId && !isWatchlist && !isHistory)
    });

    // 2. Next Up Items (Recently released / Next episodes to watch)
    const { data: nextUpData, isLoading: isNextUpLoading } = useQuery({
        queryKey: ['KhyloHome', 'NextUp', userId],
        queryFn: async () => {
            if (!api || !userId) return [];
            const res = await getShowApi(api).getNextUp({
                userId,
                limit: 16,
                fields: HERO_ITEM_FIELDS
            });
            return res.data.Items || [];
        },
        staleTime: 0,
        enabled: Boolean(api && userId && !isWatchlist && !isHistory)
    });

    const isHome = !isWatchlist && !isHistory && !isContinuePage;

    // 3. Recently added: films, and shows with their new episodes grouped. Not music, which has its own pages.
    const { data: latestData, isLoading: isLatestLoading } = useQuery({
        queryKey: ['KhyloHome', 'Latest', userId],
        queryFn: async () => {
            const res = await getLibraryApi(api!).getLatestMedia({
                userId,
                includeItemTypes: [BaseItemKind.Movie, BaseItemKind.Episode, BaseItemKind.Video, BaseItemKind.MusicVideo],
                limit: 20,
                fields: HERO_ITEM_FIELDS
            });
            return res.data;
        },
        enabled: Boolean(api && userId && isHome)
    });

    // 4. The newest in each film and show library. Built from the library list, so a new library gets its row by itself.
    const { data: userLibraries } = useUserLibraries();
    const rowLibraries = useMemo(() => (userLibraries ?? [])
        .filter(v => v.CollectionType === 'movies' || v.CollectionType === 'tvshows')
        .slice(0, MAX_LIBRARY_ROWS), [userLibraries]);
    const libraryRows = useQueries({
        queries: rowLibraries.map(library => ({
            queryKey: ['KhyloHome', 'NewIn', userId, library.Id],
            queryFn: async () => {
                const res = await getLibraryApi(api!).getLatestMedia({ userId, parentId: library.Id, limit: 18, fields: HERO_ITEM_FIELDS });
                return res.data;
            },
            enabled: Boolean(api && userId && isHome)
        }))
    });

    // Your favorites (the same list as the Watchlist page)
    const { data: favoritesData } = useQuery({
        queryKey: ['KhyloHome', 'Favorites', userId],
        queryFn: async () => {
            const res = await getLibraryApi(api!).getItems({
                userId,
                isFavorite: true,
                recursive: true,
                includeItemTypes: [BaseItemKind.Movie, BaseItemKind.Series],
                sortBy: [ItemSortBy.DatePlayed, ItemSortBy.SortName],
                sortOrder: [SortOrder.Descending],
                limit: 16,
                fields: HERO_ITEM_FIELDS
            });
            return res.data.Items || [];
        },
        enabled: Boolean(api && userId && isHome)
    });

    // 5. Recommended / Popular on Server (Highest Community Rating)
    const { data: recommendedData } = useQuery({
        queryKey: ['KhyloHome', 'Recommended', userId],
        queryFn: async () => {
            if (!api || !userId) return [];
            const res = await getLibraryApi(api).getItems({
                userId,
                includeItemTypes: [BaseItemKind.Movie, BaseItemKind.Series],
                sortBy: [ItemSortBy.CommunityRating],
                sortOrder: [SortOrder.Descending],
                recursive: true,
                limit: 16,
                fields: HERO_ITEM_FIELDS
            });
            return (res.data.Items || []).filter(item => item.CommunityRating && item.CommunityRating > 0);
        },
        enabled: Boolean(api && userId && isHome)
    });

    // 6. Collections / BoxSets (Home)
    const { data: collectionsData } = useQuery({
        queryKey: ['KhyloHome', 'Collections', userId],
        queryFn: async () => {
            if (!api || !userId) return [];
            const res = await getLibraryApi(api).getItems({
                userId,
                includeItemTypes: [BaseItemKind.BoxSet],
                limit: 8,
                recursive: true,
                fields: [
                    ItemFields.ChildCount,
                    ItemFields.PrimaryImageAspectRatio,
                    ItemFields.Overview
                ]
            });
            return res.data.Items || [];
        },
        enabled: Boolean(api && userId && isHome)
    });

    // 7. Watchlist Data (Favorites)
    const { data: watchlistData, isLoading: isWatchlistLoading } = useQuery({
        queryKey: ['KhyloWatchlist', userId, watchlistFilter],
        queryFn: async () => {
            if (!api || !userId) return [];
            const includeItemTypes = watchlistFilter === 'movies'
                ? [BaseItemKind.Movie]
                : watchlistFilter === 'shows'
                    ? [BaseItemKind.Series]
                    : [BaseItemKind.Movie, BaseItemKind.Series];

            const res = await getLibraryApi(api).getItems({
                userId,
                isFavorite: true,
                recursive: true,
                includeItemTypes,
                fields: HERO_ITEM_FIELDS,
                sortBy: [ItemSortBy.SortName],
                sortOrder: [SortOrder.Ascending]
            });
            return res.data.Items || [];
        },
        enabled: Boolean(api && userId && isWatchlist)
    });

    // 8. History: what was watched, newest first. Only films, episodes and videos: without a type filter the
    // folders, playlists and collections that count as "played" came too. Songs have their own page.
    const { data: historyData, isLoading: isHistoryLoading } = useQuery({
        queryKey: ['KhyloHistory', userId],
        queryFn: async () => {
            if (!api || !userId) return [];
            const res = await getLibraryApi(api).getItems({
                userId,
                isPlayed: true,
                includeItemTypes: [BaseItemKind.Movie, BaseItemKind.Episode, BaseItemKind.Video, BaseItemKind.MusicVideo],
                sortBy: [ItemSortBy.DatePlayed],
                sortOrder: [SortOrder.Descending],
                recursive: true,
                limit: 50,
                fields: HERO_ITEM_FIELDS
            });
            return res.data.Items || [];
        },
        enabled: Boolean(api && userId && isHistory)
    });

    // 1. Movies & TV Shows Continue Watching Queue (Strictly Video media only)
    // Strictly shows only ONE episode per series (the left-off episode, or next if finished)
    // Explicit Rule: Strictly Episode, Movie, or Video. NEVER Series or Season containers.
    const { inProgressItems, nextUpItems } = useMemo(() => {
        const inProgress: BaseItemDto[] = [];
        const upNext: BaseItemDto[] = [];
        const seenIds = new Set<string>();
        const seenSeries = new Set<string>();

        // 1. Sort resumeData so the most recently played episode/media is evaluated first
        const sortedResume = [ ...(resumeData || []) ].sort((a, b) => {
            const dateA = a.UserData?.LastPlayedDate ? new Date(a.UserData.LastPlayedDate).getTime() : 0;
            const dateB = b.UserData?.LastPlayedDate ? new Date(b.UserData.LastPlayedDate).getTime() : 0;
            return dateB - dateA;
        });

        // Index in-progress episodes from resumeData by SeriesId / SeriesName for fast resolution
        const inProgressEpBySeries = new Map<string, BaseItemDto>();
        for (const r of sortedResume) {
            if (r.Type === BaseItemKind.Episode && (r.UserData?.PlaybackPositionTicks || 0) > 0) {
                const sKey = r.SeriesId || r.SeriesName;
                if (sKey && !inProgressEpBySeries.has(sKey)) {
                    inProgressEpBySeries.set(sKey, r);
                }
            }
        }

        // Map nextUp episodes by SeriesId for fallback lookup when an episode was completed
        const nextUpBySeries = new Map<string, BaseItemDto>();
        for (const nextUpItem of (nextUpData || [])) {
            if (nextUpItem.Type === BaseItemKind.Episode) {
                const sKey = nextUpItem.SeriesId || nextUpItem.SeriesName;
                if (sKey && !nextUpBySeries.has(sKey)) {
                    nextUpBySeries.set(sKey, nextUpItem);
                }
            }
        }

        // 2. Prioritize active in-progress media (items with PlaybackPositionTicks) - exactly 1 per series
        for (const rawItem of sortedResume) {
            if (!rawItem.Id) continue;
            // Explicitly exclude books, ebooks, and audiobooks from video Continue Watching
            if (isAudiobookMediaItem(rawItem) || isEbookMediaItem(rawItem)) continue;

            let item = rawItem;

            // If rawItem is a container (Series or Season), NEVER display the container directly!
            if (rawItem.Type === BaseItemKind.Series || rawItem.Type === BaseItemKind.Season) {
                const sKey = rawItem.SeriesId || (rawItem.Type === BaseItemKind.Series ? rawItem.Id : null);
                // Resolve to in-progress episode if available, else nextUp episode
                if (sKey && inProgressEpBySeries.has(sKey)) {
                    item = inProgressEpBySeries.get(sKey)!;
                } else if (sKey && nextUpBySeries.has(sKey)) {
                    item = nextUpBySeries.get(sKey)!;
                } else {
                    // Container cannot be resolved to a playable episode, skip completely
                    continue;
                }
            }

            // Strictly allow ONLY leaf playable video items: Episode, Movie, Video
            const isPlayableVideo = item.Type === BaseItemKind.Episode || item.Type === BaseItemKind.Movie || item.Type === BaseItemKind.Video;
            if (!isPlayableVideo) continue;

            if (!item.Id || seenIds.has(item.Id)) continue;

            const seriesKey = item.SeriesId || (item.Type === BaseItemKind.Episode ? item.SeriesName : null);
            if (seriesKey && seenSeries.has(seriesKey)) continue;
            if (hiddenContinueIds.has(item.Id) || (item.SeriesId && hiddenContinueIds.has(item.SeriesId))) continue;

            inProgress.push(item);
            seenIds.add(item.Id);
            if (seriesKey) {
                seenSeries.add(seriesKey);
            }
        }

        // 3. Next up: the next episode of every show that isn't already in progress - exactly 1 per series
        if (nextUpData && nextUpData.length > 0) {
            for (const item of nextUpData) {
                if (!item.Id || seenIds.has(item.Id)) continue;
                if (item.Type !== BaseItemKind.Episode) continue;
                if (isAudiobookMediaItem(item) || isEbookMediaItem(item)) continue;

                const seriesKey = item.SeriesId || item.SeriesName;
                if (seriesKey && seenSeries.has(seriesKey)) continue;
                if (hiddenContinueIds.has(item.Id) || (item.SeriesId && hiddenContinueIds.has(item.SeriesId))) continue;

                upNext.push(item);
                seenIds.add(item.Id);
                if (seriesKey) {
                    seenSeries.add(seriesKey);
                }
            }
        }

        return { inProgressItems: inProgress, nextUpItems: upNext };
    }, [resumeData, nextUpData, hiddenContinueIds]);

    // The Continue page shows both together
    const continueWatchingItems = useMemo(() => [ ...inProgressItems, ...nextUpItems ], [ inProgressItems, nextUpItems ]);

    // 2. Dedicated Continue Listening Queue (Audiobooks only, collapsed multi-parts)
    const continueListeningItems = useMemo(() => {
        const audioCandidates: BaseItemDto[] = [];
        const seenIds = new Set<string>();

        const sortedResume = [ ...(resumeData || []) ].sort((a, b) => {
            const dateA = a.UserData?.LastPlayedDate ? new Date(a.UserData.LastPlayedDate).getTime() : 0;
            const dateB = b.UserData?.LastPlayedDate ? new Date(b.UserData.LastPlayedDate).getTime() : 0;
            return dateB - dateA;
        });

        for (const item of sortedResume) {
            if (!item.Id || seenIds.has(item.Id)) continue;
            if (!isAudiobookMediaItem(item)) continue;
            if (hiddenContinueIds.has(item.Id)) continue;

            audioCandidates.push(item);
            seenIds.add(item.Id);
        }

        return collapseBookParts(audioCandidates);
    }, [resumeData, hiddenContinueIds]);

    const handleRemoveContinueWatching = (removedItem: BaseItemDto, mode: 'episode' | 'series') => {
        setHiddenContinueIds(prev => {
            const next = new Set(prev);
            if (mode === 'series' && removedItem.SeriesId) {
                next.add(removedItem.SeriesId);
            }
            if (removedItem.Id) {
                next.add(removedItem.Id);
            }
            return next;
        });
        void queryClient.invalidateQueries({ queryKey: ['KhyloHome', 'Resume'] });
        void queryClient.invalidateQueries({ queryKey: ['KhyloHome', 'NextUp'] });
    };

    const handleRemoveContinueAudiobook = (removedItem: BaseItemDto) => {
        if (removedItem.Id) {
            setHiddenContinueIds(prev => new Set(prev).add(removedItem.Id!));
        }
        void queryClient.invalidateQueries({ queryKey: ['KhyloHome', 'Resume'] });
    };

    // The top: a few things to carry on with, then what's new. Each needs a wide picture to fill it.
    const features = useMemo(() => {
        const seen = new Set<string>();
        const out: HeroFeature[] = [];
        const add = (items: BaseItemDto[], why: string, max: number) => {
            let added = 0;
            for (const item of items) {
                const key = item.SeriesId || item.Id;
                if (added === max) return;
                if (!key || seen.has(key) || !getHeroImageUrl(api, item)) continue;
                seen.add(key);
                out.push({ item, why });
                added++;
            }
        };
        add(inProgressItems, 'Continue watching', 2);
        add(nextUpItems, 'Up next', 1);
        add(latestData ?? [], 'Recently added', 4);
        return out;
    }, [ api, inProgressItems, nextUpItems, latestData ]);

    // Chronological grouping for History
    const historyGroups = useMemo(() => {
        if (!historyData || historyData.length === 0) return [];

        const now = Date.now();
        const oneDay = 24 * 60 * 60 * 1000;
        const sevenDays = 7 * oneDay;
        const thirtyDays = 30 * oneDay;

        const groups: { label: string; items: BaseItemDto[] }[] = [
            { label: 'Today', items: [] },
            { label: 'Yesterday', items: [] },
            { label: 'This week', items: [] },
            { label: 'Earlier this month', items: [] },
            { label: 'Older', items: [] }
        ];

        for (const item of historyData) {
            const lastPlayedDate = item.UserData?.LastPlayedDate ? new Date(item.UserData.LastPlayedDate).getTime() : 0;
            const diff = now - lastPlayedDate;

            if (diff < oneDay) {
                groups[0].items.push(item);
            } else if (diff < 2 * oneDay) {
                groups[1].items.push(item);
            } else if (diff < sevenDays) {
                groups[2].items.push(item);
            } else if (diff < thirtyDays) {
                groups[3].items.push(item);
            } else {
                groups[4].items.push(item);
            }
        }

        return groups.filter(g => g.items.length > 0);
    }, [historyData]);

    // --- Continue, Watchlist and History: a title, what's in it, then a grid ---
    if (isContinuePage) {
        const isVideoTab = continueTab === 'watching';
        const tabItems = { watching: continueWatchingItems, listening: continueListeningItems }[continueTab];
        return (
            <MyStuffPage
                title='Continue'
                count={tabItems.length}
                isLoading={isResumeLoading || (isVideoTab && isNextUpLoading)}
                shape={isVideoTab ? 'wide' : 'book'}
                toolbar={
                    <KhyloSegment
                        label='What to continue'
                        options={CONTINUE_TABS}
                        value={continueTab}
                        onChange={type => setSearchParams({ tab: 'continue', type }, { replace: true })}
                    />
                }
                emptyIcon={<PlayCircleOutlineIcon />}
                emptyTitle='Nothing in progress'
                emptyText={CONTINUE_EMPTY[continueTab]}
            >
                {tabItems.map(item => (
                    <KhyloMediaCard
                        key={item.Id}
                        item={item}
                        variant={isVideoTab ? 'continue' : 'book'}
                        onRemoveFromContinue={isVideoTab ? handleRemoveContinueWatching : handleRemoveContinueAudiobook}
                    />
                ))}
            </MyStuffPage>
        );
    }

    if (isWatchlist) {
        return (
            <MyStuffPage
                title='Watchlist'
                count={watchlistData?.length ?? 0}
                isLoading={isWatchlistLoading}
                toolbar={<KhyloSegment label='What to show' options={WATCHLIST_FILTERS} value={watchlistFilter} onChange={setWatchlistFilter} />}
                emptyIcon={<BookmarkBorderIcon />}
                emptyTitle='Nothing saved yet'
                emptyText='Add a movie or show to your watchlist from its page, or by right-clicking it, and it waits for you here.'
                emptyAction={<KhyloButton variant='primary' onClick={() => navigate('/home')}>Find something to watch</KhyloButton>}
            >
                {watchlistData?.map(item => <KhyloMediaCard key={item.Id} item={item} />)}
            </MyStuffPage>
        );
    }

    if (isHistory) {
        return (
            <MyStuffPage
                title='History'
                count={historyData?.length ?? 0}
                isLoading={isHistoryLoading}
                emptyIcon={<HistoryIcon />}
                emptyTitle='Nothing watched yet'
                emptyText='Movies and episodes you finish are listed here, newest first.'
                emptyAction={<KhyloButton variant='primary' onClick={() => navigate('/home')}>Find something to watch</KhyloButton>}
                groups={historyGroups.map(group => ({
                    label: group.label,
                    children: group.items.map(item => <KhyloMediaCard key={item.Id} item={item} />)
                }))}
            />
        );
    }

    // --- Home ---
    const isContinueLoading = isResumeLoading && inProgressItems.length === 0;

    return (
        <div className='khylo-home'>
            <KhyloHero features={features} isLoading={isResumeLoading || isLatestLoading} />

            <div className={classNames('khylo-home__rows', { 'khylo-home__rows--first': features.length === 0 && !isResumeLoading && !isLatestLoading })}>
                <KhyloContentRail
                    id='continue-watching'
                    title='Continue watching'
                    items={inProgressItems}
                    variant='continue'
                    isLoading={isContinueLoading}
                    onShowAll={() => navigate('/home?tab=continue')}
                    onRemoveFromContinue={handleRemoveContinueWatching}
                />
                <KhyloContentRail id='next-up' title='Next up' items={nextUpItems} variant='continue' onRemoveFromContinue={handleRemoveContinueWatching} />
                <KhyloContentRail
                    id='continue-listening'
                    title='Continue listening'
                    className='khylo-row--compact'
                    items={continueListeningItems}
                    variant='book'
                    onShowAll={() => navigate('/home?tab=continue&type=listening')}
                    onRemoveFromContinue={handleRemoveContinueAudiobook}
                />
                <KhyloContentRail id='favorites' title='Your favorites' items={favoritesData} onShowAll={() => navigate('/home?tab=watchlist')} />
                <KhyloTvNowRow />
                <KhyloContentRail id='recently-added' title='Recently added' items={latestData} isLoading={isLatestLoading} />
                {rowLibraries.map((library, i) => (
                    <KhyloContentRail
                        key={library.Id}
                        title={`New in ${library.Name}`}
                        items={libraryRows[i]?.data}
                        onShowAll={() => navigate(getLibraryRoute(library))}
                    />
                ))}
                <KhyloContentRail id='recommended-for-you' title='Highest rated' items={recommendedData} />
                <KhyloContentRail id='collections' title='Collections' items={collectionsData} variant='collection' onShowAll={() => navigate('/boxsets')} />
            </div>
        </div>
    );
};

interface MyStuffPageProps {
    title: string;
    count: number;
    isLoading: boolean;
    shape?: 'poster' | 'wide' | 'book';
    toolbar?: ReactNode;
    emptyIcon: ReactNode;
    emptyTitle: string;
    emptyText: string;
    emptyAction?: ReactNode;
    children?: ReactNode;
    groups?: { label: string; children: ReactNode }[];
}

const SKELETONS = Array.from({ length: 12 }, (_, i) => i);

/** Continue, Watchlist and History share one page: a title with its count, a choice, and a grid of cards. */
const MyStuffPage: FC<MyStuffPageProps> = ({ title, count, isLoading, shape = 'poster', toolbar, emptyIcon, emptyTitle, emptyText, emptyAction, children, groups }) => {
    const grid = `khylo-subview__grid khylo-subview__grid--${shape}`;
    return (
        <div className='khylo-subview'>
            <header className='khylo-subview__header'>
                <h1>{title}</h1>
                {count > 0 && <span className='khylo-subview__count'>{`${count} ${count === 1 ? 'title' : 'titles'}`}</span>}
                {toolbar && <div className='khylo-subview__toolbar'>{toolbar}</div>}
            </header>

            {isLoading && count === 0 && (
                <div className={grid}>
                    {SKELETONS.map(n => <KhyloSkeleton key={n} variant='card' aspectRatio={shape === 'wide' ? '16:9' : '2:3'} />)}
                </div>
            )}
            {count > 0 && !groups && <div className={grid}>{children}</div>}
            {groups?.map(group => (
                <section key={group.label} className='khylo-subview__group' aria-label={group.label}>
                    <h2>{group.label}</h2>
                    <div className={grid}>{group.children}</div>
                </section>
            ))}
            {!isLoading && count === 0 && (
                <div className='khylo-subview__empty'>
                    {emptyIcon}
                    <h2>{emptyTitle}</h2>
                    <p>{emptyText}</p>
                    {emptyAction}
                </div>
            )}
        </div>
    );
};
