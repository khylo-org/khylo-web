import DOMPurify from 'dompurify';
import React, { useCallback, useState, useEffect, useMemo, type FC, type ReactElement } from 'react';
import { isMusicItem, openPlaylistEditor } from '../music/musicItems';
import { takeDiscReturn } from '../disc/discReturn';
import { KhyloDiscMenu } from '../disc/KhyloDiscMenu';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import AlbumOutlinedIcon from '@mui/icons-material/AlbumOutlined';
import ShuffleIcon from '@mui/icons-material/Shuffle';
import BookmarkBorderIcon from '@mui/icons-material/BookmarkBorder';
import BookmarkIcon from '@mui/icons-material/Bookmark';
import FavoriteIcon from '@mui/icons-material/Favorite';
import FavoriteBorderIcon from '@mui/icons-material/FavoriteBorder';
import { openMetadataEditor } from '../metadata/metadataApi';
import MovieCreationOutlinedIcon from '@mui/icons-material/MovieCreationOutlined';
import CloseIcon from '@mui/icons-material/Close';
import CheckIcon from '@mui/icons-material/Check';
import MenuBookIcon from '@mui/icons-material/MenuBook';
import HeadsetIcon from '@mui/icons-material/Headset';
import LibraryAddOutlinedIcon from '@mui/icons-material/LibraryAddOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import PlaylistAddCheckIcon from '@mui/icons-material/PlaylistAddCheck';
import TuneIcon from '@mui/icons-material/Tune';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import classNames from 'classnames';

import type { BaseItemDto } from '@khylo/sdk/lib/generated-client/models/base-item-dto';
import { BaseItemKind } from '@khylo/sdk/lib/generated-client/models/base-item-kind';
import { ItemFields } from '@khylo/sdk/lib/generated-client/models/item-fields';
import { ItemSortBy } from '@khylo/sdk/lib/generated-client/models/item-sort-by';
import { SortOrder } from '@khylo/sdk/lib/generated-client/models/sort-order';
import { getLibraryApi } from '@khylo/sdk/lib/utils/api/library-api';
import { getShowApi } from '@khylo/sdk/lib/utils/api/show-api';
import { getUserDataApi } from '@khylo/sdk/lib/utils/api/user-data-api';

import { useApi } from 'hooks/useApi';
import ConfirmDialog from 'components/ConfirmDialog';
import { KhyloCollectionDialog, type KhyloCollectionDialogMode } from '../collections/KhyloCollectionDialog';
import { COLLECTION_QUERY_KEYS, deleteCollection, removeFromCollection } from '../collections/collectionsApi';
import { KhyloButton } from '../ui/KhyloButton';
import { setPageArt } from '../desktop/pointer';
import { KhyloContentRail } from '../media/KhyloContentRail';
import { KhyloMediaCard } from '../media/KhyloMediaCard';
import { EpisodeRow, PeopleRow, SeasonPicker, TitleFacts, describeResolution } from './TitleSections';
import { ServerConnections } from 'lib/khylo-apiclient';
import {
    getCardLine,
    getHeroImageUrl,
    getItemImageUrl,
    getPlaybackPercentage,
    formatTicksToDuration,
    formatTicksToTrackTime,
    formatTimeRemaining,
    playMediaItem,
    removeFromContinueWatching,
    isEbookMediaItem,
    isAudiobookMediaItem,
    getAudiobookParts,
    getAudiobookTitle
} from '../media/mediaUtils';
import './KhyloDetailsView.scss';

// What can go in a collection from its own page
const COLLECTABLE_TYPES: string[] = [ BaseItemKind.Movie, BaseItemKind.Series, BaseItemKind.Video, BaseItemKind.MusicVideo ];

// Summaries from book and music sources often carry formatting (paragraphs, headings, italics). Keep that
// formatting, but only safe text tags: no links, images, scripts or styles.
const OVERVIEW_TAGS = [ 'p', 'br', 'em', 'i', 'b', 'strong', 'u', 'h3', 'h4', 'h5', 'ul', 'ol', 'li', 'blockquote', 'div', 'span' ];
const overviewHtml = (text: string) => DOMPurify.sanitize(text.includes('<') ? text : text.replace(/\n/g, '<br>'), {
    ALLOWED_TAGS: OVERVIEW_TAGS,
    ALLOWED_ATTR: []
});

const isComicPath = (path?: string | null) => /\.(cbz|cbr|cbt|cb7)$/i.test(path ?? '');

export const KhyloDetailsView: FC = () => {
    const [ searchParams ] = useSearchParams();
    const itemId = searchParams.get('id') || searchParams.get('itemId') || '';
    const navigate = useNavigate();
    const { api, user } = useApi();
    const userId = user?.Id;

    const [ selectedSeasonId, setSelectedSeasonId ] = useState<string>('');
    const [ isOverviewOpen, setIsOverviewOpen ] = useState(false);
    const [ isFav, setIsFav ] = useState<boolean | null>(null);
    const [ isPlayed, setIsPlayed ] = useState<boolean | null>(null);
    const [ logoFailed, setLogoFailed ] = useState(false);
    const [ isRemovedFromContinue, setIsRemovedFromContinue ] = useState(false);
    const [ discMenuOpen, setDiscMenuOpen ] = useState(false);
    const [ discReturn, setDiscReturn ] = useState<{ state?: string }>();
    const [ showRemovePrompt, setShowRemovePrompt ] = useState(false);
    const [ removedEpisodeIds, setRemovedEpisodeIds ] = useState<Set<string>>(() => new Set());
    const [ trackFavorites, setTrackFavorites ] = useState<Record<string, boolean>>({});
    const [ collectionDialog, setCollectionDialog ] = useState<KhyloCollectionDialogMode | null>(null);
    const [ isDeleteCollectionOpen, setIsDeleteCollectionOpen ] = useState(false);
    const queryClient = useQueryClient();

    useEffect(() => {
        setLogoFailed(false);
        setIsOverviewOpen(false);
        setIsFav(null);
        setIsPlayed(null);
        setIsRemovedFromContinue(false);
        setShowRemovePrompt(false);
        setRemovedEpisodeIds(new Set());
        setTrackFavorites({});
        setSelectedSeasonId('');
        window.scrollTo({ top: 0 });
    }, [itemId]);

    // 1. Fetch Item Details
    const { data: item, isLoading: isItemLoading, isError: isItemError } = useQuery({
        queryKey: ['KhyloItemDetails', itemId, userId],
        queryFn: async () => {
            if (!api || !itemId) return null;
            const itemRes = await getLibraryApi(api).getItem({
                userId: userId || undefined,
                itemId
            });
            return itemRes.data as BaseItemDto;
        },
        enabled: Boolean(api && itemId)
    });

    const isSeries = item?.Type === BaseItemKind.Series;
    const isBoxSet = item?.Type === BaseItemKind.BoxSet;
    const isPlaylist = item?.Type === BaseItemKind.Playlist;
    const isAlbum = item?.Type === BaseItemKind.MusicAlbum;
    // A podcast show: its page lists the episodes, newest first
    const isPodcast = String(item?.Type) === 'Podcast';

    // Songs and other music items get the quieter music styling
    const isMusicSection = isMusicItem(item);
    const isAudio = item?.Type === BaseItemKind.Audio;
    const isArtist = item?.Type === BaseItemKind.MusicArtist;
    const isBook = isEbookMediaItem(item);
    const isAudioBook = !isBook && (
        isAudiobookMediaItem(item) ||
        (item?.Type === BaseItemKind.Audio && (item.Genres?.some(g => g.toLowerCase().includes('audiobook')) || item.AlbumArtist?.toLowerCase().includes('narrat')))
    );
    const isMusic = isAlbum || (isAudio && !isAudioBook) || isArtist;
    const isLiterature = isBook || isAudioBook;
    // A DVD: an ISO image or a VIDEO_TS folder. It has its own menu (scenes, audio, subtitles, extras)
    const isDisc = Boolean(item && (String(item.VideoType) === 'Dvd' || (String(item.VideoType) === 'Iso' && String(item.IsoType) === 'Dvd')));
    // The film, or something started from the disc's own menu, has just ended: back to that menu
    useEffect(() => {
        const found = isDisc ? takeDiscReturn(itemId) : undefined;
        if (!found) return;
        setDiscReturn(found);
        setDiscMenuOpen(true);
    }, [ isDisc, itemId ]);
    const closeDiscMenu = useCallback(() => {
        setDiscMenuOpen(false);
        setDiscReturn(undefined);
    }, []);

    const isCollectable = Boolean(item?.Type && COLLECTABLE_TYPES.includes(item.Type));
    const trackHeading = isPodcast ? 'Episodes' : isAudioBook ? 'Chapters' : 'Songs';
    let peopleHeading = 'Cast & crew';
    if (String(item?.Type) === 'Comic' || isComicPath(item?.Path)) peopleHeading = 'Creators';
    else if (isAudioBook) peopleHeading = 'Authors & narrators';
    else if (isLiterature) peopleHeading = 'Authors';
    // For collections the server sets CanDelete for whoever may change it: the owner of a personal
    // collection, or a collection manager for a shared one
    const canEditCollection = isBoxSet && Boolean(item?.CanDelete);

    const refreshCollections = async () => {
        await Promise.all(COLLECTION_QUERY_KEYS.map(key => queryClient.invalidateQueries({ queryKey: [key] })));
    };

    const handleRemoveFromCollection = async (childId: string) => {
        if (!api || !item?.Id) return;
        try {
            await removeFromCollection(api, item.Id, [childId]);
            await refreshCollections();
        } catch (err) {
            console.error('[Collections] remove failed', err);
        }
    };

    const handleDeleteCollection = async () => {
        setIsDeleteCollectionOpen(false);
        if (!api || !item?.Id) return;
        try {
            await deleteCollection(api, item.Id);
            await refreshCollections();
            navigate(-1);
        } catch (err) {
            console.error('[Collections] delete failed', err);
        }
    };

    // If item is a Music Artist, redirect straight to the dedicated Music Streaming Artist Hub
    useEffect(() => {
        if (item?.Type === BaseItemKind.MusicArtist && item?.Id) {
            navigate(`/music?artistId=${item.Id}`, { replace: true });
        }
    }, [item, navigate]);

    // 2. Fetch Seasons (if Series)
    const { data: rawSeasons } = useQuery({
        queryKey: ['KhyloSeriesSeasons', itemId, userId],
        queryFn: async () => {
            if (!api || !userId || !itemId || !isSeries) return [];
            const res = await getShowApi(api).getSeasons({
                userId,
                seriesId: itemId
            });
            return res.data.Items || [];
        },
        enabled: Boolean(api && userId && itemId && isSeries)
    });

    // 4. Fetch Next Up Episode for Series
    const { data: seriesNextUp } = useQuery({
        queryKey: ['KhyloSeriesNextUp', itemId, userId],
        queryFn: async () => {
            if (!api || !userId || !itemId || !isSeries) return null;
            const res = await getShowApi(api).getNextUp({
                userId,
                seriesId: itemId,
                limit: 1,
                fields: [
                    ItemFields.PrimaryImageAspectRatio,
                    ItemFields.Overview
                ]
            });
            return res.data.Items?.[0] || null;
        },
        enabled: Boolean(api && userId && itemId && isSeries)
    });

    // Numbered seasons first; Specials (season 0) and unnumbered folders such as "DVD Extras" last
    const seasons = useMemo(() => {
        if (!rawSeasons) return rawSeasons;
        const isRegular = (season: BaseItemDto) => (season.IndexNumber ?? 0) > 0;
        return [ ...rawSeasons.filter(isRegular), ...rawSeasons.filter(season => !isRegular(season)) ];
    }, [rawSeasons]);

    // Default season: the numbered season holding the next / in-progress episode, otherwise the first numbered season
    const nextUpSeasonId = seriesNextUp?.SeasonId;
    const hasNextUpSeason = Boolean(nextUpSeasonId && seasons?.some(season => season.Id === nextUpSeasonId && (season.IndexNumber ?? 0) > 0));
    const defaultSeasonId = hasNextUpSeason ? nextUpSeasonId : seasons?.[0]?.Id;
    const activeSeasonId = selectedSeasonId || defaultSeasonId || '';

    // 3. Fetch Episodes for selected season
    const { data: episodes } = useQuery({
        queryKey: ['KhyloSeasonEpisodes', itemId, activeSeasonId, userId],
        queryFn: async () => {
            if (!api || !userId || !itemId || !isSeries || !activeSeasonId) return [];
            const res = await getShowApi(api).getEpisodes({
                userId,
                seriesId: itemId,
                seasonId: activeSeasonId,
                fields: [
                    ItemFields.PrimaryImageAspectRatio,
                    ItemFields.Overview,
                    ItemFields.Path,
                    ItemFields.MediaSources
                ]
            });
            const rawItems = res.data.Items || [];

            // Identify active season number to resolve matching season folder
            const activeSeason = seasons?.find(s => s.Id === activeSeasonId);
            const activeSeasonNumber = activeSeason?.IndexNumber;

            // 1. Filter out obvious extras, bonus clips, featurettes, samples, and 0-minute/under-90-second clips
            const validEpisodes = rawItems.filter(item => {
                const path = (item.Path || '').toLowerCase();

                // Exclude any bonus, extras, deleted scenes, featurettes, samples folders
                if (
                    path.includes('\\extras') ||
                    path.includes('/extras') ||
                    path.includes('extras\\') ||
                    path.includes('extras/') ||
                    path.includes('dvd extras') ||
                    path.includes('bonus') ||
                    path.includes('featurette') ||
                    path.includes('behind the scenes') ||
                    path.includes('sample') ||
                    path.includes('deleted scene')
                ) {
                    return false;
                }

                // Exclude ultra-short clips (< 90 seconds)
                if (item.RunTimeTicks && item.RunTimeTicks < 90 * 10000000) {
                    return false;
                }

                return true;
            });

            // 2. Deduplicate episodes by IndexNumber (Episode number)
            const episodeMap = new Map<number, BaseItemDto>();

            for (const ep of validEpisodes) {
                const idx = ep.IndexNumber ?? 0;
                if (!episodeMap.has(idx)) {
                    episodeMap.set(idx, ep);
                } else {
                    const existing = episodeMap.get(idx)!;
                    const existingPath = (existing.Path || '').toLowerCase();
                    const epPath = (ep.Path || '').toLowerCase();

                    // Prioritize episode whose path contains the current season number
                    const sPattern = activeSeasonNumber !== undefined ? `season ${activeSeasonNumber}` : '';
                    const sPatternPadded = activeSeasonNumber !== undefined ? `season 0${activeSeasonNumber}` : '';

                    const epMatches = sPattern ? (epPath.includes(sPattern) || epPath.includes(sPatternPadded)) : false;
                    const existingMatches = sPattern ? (existingPath.includes(sPattern) || existingPath.includes(sPatternPadded)) : false;

                    if (epMatches && !existingMatches) {
                        episodeMap.set(idx, ep);
                    } else if (!existingMatches) {
                        // Prefer episode with longest/full runtime
                        if ((ep.RunTimeTicks || 0) > (existing.RunTimeTicks || 0)) {
                            episodeMap.set(idx, ep);
                        }
                    }
                }
            }

            return Array.from(episodeMap.values()).sort((a, b) => (a.IndexNumber ?? 0) - (b.IndexNumber ?? 0));
        },
        enabled: Boolean(api && userId && itemId && isSeries && activeSeasonId)
    });

    // 4b. Fetch Children for Collections (BoxSets) and Playlists
    const { data: collectionChildren } = useQuery({
        queryKey: ['KhyloCollectionChildren', itemId, userId],
        queryFn: async () => {
            if (!api || !userId || !itemId || (!isBoxSet && !isPlaylist)) return [];
            const res = await getLibraryApi(api).getItems({
                userId,
                parentId: itemId,
                fields: [
                    ItemFields.PrimaryImageAspectRatio,
                    ItemFields.Overview,
                    ItemFields.Genres,
                    ItemFields.ChildCount
                ]
            });
            return res.data.Items || [];
        },
        enabled: Boolean(api && userId && itemId && (isBoxSet || isPlaylist))
    });

    // 4c. Fetch Tracks for Music Albums or Audiobooks
    const { data: albumTracks } = useQuery({
        queryKey: ['KhyloAlbumTracks', itemId, userId],
        queryFn: async () => {
            if (!api || !userId || !itemId || (!isAlbum && !isAudioBook && !isPodcast)) return [];
            // One part of a book: list every part of it (the files beside it in the book's folder)
            if (isAudioBook && item && !item.IsFolder) {
                const parts = await getAudiobookParts(item, item.ServerId ?? undefined);
                return parts.length > 1 ? parts : [];
            }
            const res = await getLibraryApi(api).getItems({
                userId,
                parentId: itemId,
                recursive: true,
                includeItemTypes: isPodcast
                    ? ['PodcastEpisode' as BaseItemKind]
                    : isAlbum
                        ? [BaseItemKind.Audio]
                        : [BaseItemKind.AudioBook, BaseItemKind.Audio, BaseItemKind.Book],
                sortBy: isPodcast
                    ? [ItemSortBy.PremiereDate, ItemSortBy.DateCreated, ItemSortBy.SortName]
                    : [ItemSortBy.ParentIndexNumber, ItemSortBy.IndexNumber, ItemSortBy.SortName],
                sortOrder: [isPodcast ? SortOrder.Descending : SortOrder.Ascending],
                fields: [
                    ItemFields.PrimaryImageAspectRatio,
                    ItemFields.Overview,
                    ItemFields.Genres,
                    ItemFields.People,
                    ItemFields.ChildCount
                ]
            });
            return res.data.Items || [];
        },
        enabled: Boolean(api && userId && itemId && (isAlbum || isAudioBook || isPodcast))
    });

    // 4d. Fetch Artist Albums
    const { data: artistAlbums } = useQuery({
        queryKey: ['KhyloArtistAlbums', itemId, userId],
        queryFn: async () => {
            if (!api || !userId || !itemId || !isArtist) return [];
            const res = await getLibraryApi(api).getItems({
                userId,
                artistIds: [itemId],
                includeItemTypes: [BaseItemKind.MusicAlbum],
                sortBy: [ItemSortBy.ProductionYear, ItemSortBy.SortName],
                sortOrder: [SortOrder.Descending, SortOrder.Ascending],
                recursive: true,
                fields: [
                    ItemFields.PrimaryImageAspectRatio,
                    ItemFields.Overview,
                    ItemFields.Genres,
                    ItemFields.ChildCount
                ]
            });
            return res.data.Items || [];
        },
        enabled: Boolean(api && userId && itemId && isArtist)
    });

    // 4e. Fetch Book Children for Book Folders or Authors
    const { data: bookItems } = useQuery({
        queryKey: ['KhyloBookChildren', itemId, userId, item?.ParentId],
        queryFn: async () => {
            if (!api || !userId || !itemId || !isBook) return [];
            const queryParentId = item?.IsFolder ? itemId : (item?.ParentId || itemId);
            const res = await getLibraryApi(api).getItems({
                userId,
                parentId: queryParentId,
                recursive: true,
                includeItemTypes: [BaseItemKind.Book],
                sortBy: [ItemSortBy.SortName],
                sortOrder: [SortOrder.Ascending],
                fields: [
                    ItemFields.PrimaryImageAspectRatio,
                    ItemFields.Overview,
                    ItemFields.Genres,
                    ItemFields.People,
                    ItemFields.Path
                ]
            });
            return res.data.Items || [];
        },
        enabled: Boolean(api && userId && itemId && isBook)
    });

    // 5. Fetch Similar Titles
    const { data: similarItems } = useQuery({
        queryKey: ['KhyloSimilarItems', itemId, userId],
        queryFn: async () => {
            if (!api || !userId || !itemId) return [];
            const res = await getLibraryApi(api).getSimilarItems({
                userId,
                itemId,
                limit: 12
            });
            return res.data.Items || [];
        },
        enabled: Boolean(api && userId && itemId)
    });

    // 6. Trailers and extras kept beside the title
    const { data: extras } = useQuery({
        queryKey: ['KhyloItemExtras', itemId, userId],
        queryFn: async () => {
            const client = ServerConnections.currentApiClient();
            if (!client || !userId) return [];
            const found = await Promise.all([
                client.getLocalTrailers(userId, itemId).catch(() => []),
                client.getSpecialFeatures(userId, itemId).catch(() => [])
            ]);
            return found.flat();
        },
        enabled: Boolean(userId && itemId && item && !isMusicSection && !isLiterature && !isBoxSet && !isPlaylist && !isPodcast)
    });

    // The page takes its colour from this title's artwork
    const pageArtUrl = item ? (getHeroImageUrl(api, item, 320) || getItemImageUrl(api, item, 'primary', 320)) : null;
    useEffect(() => {
        setPageArt(pageArtUrl);
        return () => setPageArt(null);
    }, [pageArtUrl]);

    if (isItemLoading) {
        return <div className='khylo-details-message'><span className='khylo-spinner khylo-spinner--lg' role='status' aria-label='Loading' /></div>;
    }

    if (isItemError || !item) {
        return (
            <div className='khylo-details-message'>
                <h1>This title isn’t here any more</h1>
                <p>It may have been removed from the library, or the server can’t be reached right now.</p>
                <KhyloButton variant='primary' onClick={() => navigate('/home')}>Go to Home</KhyloButton>
            </div>
        );
    }

    const title = isAudioBook ? getAudiobookTitle(item) : item.Name ?? '';
    const isEpisode = item.Type === BaseItemKind.Episode;
    const logoUrl = !logoFailed && !isMusicSection && (item.ImageTags?.Logo || isEpisode) ? getItemImageUrl(api, item, 'logo', 900) : null;
    const heroUrl = getHeroImageUrl(api, item, 1920);
    const posterUrl = getItemImageUrl(api, item, 'primary', 600);
    // Music, books, podcasts and anything without a wide picture start with their cover beside the words instead
    const isCompact = !heroUrl || isMusicSection || isLiterature || isPodcast || String(item.Type) === 'PodcastEpisode' || String(item.Type) === 'Comic';
    const isSquare = isAlbum || isAudio || isPlaylist || isPodcast || String(item.Type) === 'PodcastEpisode';

    const progress = getPlaybackPercentage(item);
    const isResume = progress > 0;
    const remainingTime = isResume ? formatTimeRemaining(item.RunTimeTicks, item.UserData?.PlaybackPositionTicks) : '';

    // The episode Play starts on a show
    const playEpisode = isSeries ? seriesNextUp ?? episodes?.[0] : undefined;
    const isEpisodeStarted = Boolean(playEpisode) && getPlaybackPercentage(playEpisode!) > 0;

    // What the file offers; on a show, the next episode's
    const badgeStreams = item.MediaStreams ?? item.MediaSources?.[0]?.MediaStreams ?? [];
    const videoStream = badgeStreams.find(s => s.Type === 'Video');
    const audioStream = badgeStreams.find(s => s.Type === 'Audio');
    const resolution = describeResolution(videoStream?.Width ?? item.Width, videoStream?.Height ?? item.Height);
    const range = String(videoStream?.VideoRangeType ?? videoStream?.VideoRange ?? '');
    const badges = isMusicSection || isLiterature ? [] : [
        resolution === '1080p' || resolution === '720p' ? 'HD' : resolution,
        /dovi|vision/i.test(range) ? 'Dolby Vision' : /hdr|hlg/i.test(range) ? 'HDR' : '',
        audioStream?.Channels === 8 ? '7.1' : audioStream?.Channels === 6 ? '5.1' : ''
    ].filter(Boolean);
    const left = (item.RunTimeTicks ?? 0) - (item.UserData?.PlaybackPositionTicks ?? 0);
    const endsAt = (item.Type === BaseItemKind.Movie || isEpisode) && left > 0 ?
        `Ends at ${new Date(Date.now() + left / 10_000).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : '';

    const seasonCount = seasons?.filter(s => s.IndexNumber !== 0).length ?? 0;
    const facts = [
        item.ProductionYear && `${item.ProductionYear}${isSeries && item.Status === 'Continuing' ? ' –' : ''}`,
        isSeries ? seasonCount > 0 && `${seasonCount} ${seasonCount === 1 ? 'season' : 'seasons'}` : item.RunTimeTicks && formatTicksToDuration(item.RunTimeTicks),
        item.CommunityRating ? `★ ${item.CommunityRating.toFixed(1)}` : '',
        item.CriticRating != null ? `Critics ${Math.round(item.CriticRating)}%` : ''
    ].filter(Boolean);
    const cast = item.People?.filter(p => p.Type === 'Actor').slice(0, 3).map(p => p.Name).join(', ');
    const directors = isSeries ? '' : item.People?.filter(p => p.Type === 'Director').map(p => p.Name).join(', ');
    const credits = isCompact ? '' : [ cast && `Starring ${cast}`, directors && `Directed by ${directors}` ].filter(Boolean).join('  ·  ');
    const isLongOverview = (item.Overview?.length ?? 0) > 230;

    const trailerUrl = item.RemoteTrailers?.[0]?.Url;
    const localTrailer = extras?.find(e => String(e.Type) === 'Trailer');
    const hasTrailer = Boolean(trailerUrl || localTrailer);

    const handlePlay = () => {
        if (playEpisode) {
            handlePlayEpisode(playEpisode);
            return;
        }
        if (isAudioBook) {
            // Loads every part of the book and resumes the part the listener was in
            playMediaItem(item);
            return;
        }
        if ((isAlbum || isPodcast) && albumTracks && albumTracks.length > 0) {
            playMediaItem(albumTracks[0], { items: albumTracks, startIndex: 0 });
            return;
        }
        if (isBook) {
            let targetBook = item;
            if (bookItems && bookItems.length > 0) {
                const epubChild = bookItems.find(b => (b.Path?.toLowerCase().endsWith('.epub') || (b.Container?.toLowerCase() === 'epub')));
                targetBook = epubChild || bookItems[0];
            } else if ((item as any).PartItems && (item as any).PartItems.length > 0) {
                const epubPart = (item as any).PartItems.find((b: any) => (b.Path?.toLowerCase().endsWith('.epub') || (b.Container?.toLowerCase() === 'epub')));
                if (epubPart) {
                    targetBook = epubPart;
                }
            }
            const resumeTicks = isResume ? (targetBook.UserData?.PlaybackPositionTicks || item.UserData?.PlaybackPositionTicks || 0) : 0;
            playMediaItem(targetBook, {
                startPositionTicks: resumeTicks
            });
            return;
        }
        if (isArtist && artistAlbums && artistAlbums.length > 0) {
            playMediaItem(artistAlbums[0]);
            return;
        }
        if ((isBoxSet || isPlaylist) && collectionChildren && collectionChildren.length > 0) {
            playMediaItem(collectionChildren[0]);
            return;
        }
        if (item.Id) {
            playMediaItem(item, {
                startPositionTicks: isResume ? item.UserData?.PlaybackPositionTicks || 0 : 0
            });
        }
    };

    const handlePlayTrack = (track: BaseItemDto, index: number) => {
        if (track.Id && albumTracks) {
            playMediaItem(track, {
                items: albumTracks,
                startIndex: index
            });
        }
    };

    const handleToggleTrackFavorite = async (e: React.MouseEvent, track: BaseItemDto) => {
        e.stopPropagation();
        if (!api || !userId || !track.Id) return;
        const currentFav = trackFavorites[track.Id] ?? Boolean(track.UserData?.IsFavorite);
        const nextFav = !currentFav;
        setTrackFavorites(prev => ({ ...prev, [track.Id!]: nextFav }));
        try {
            if (nextFav) {
                await getUserDataApi(api).markFavoriteItem({ userId, itemId: track.Id });
            } else {
                await getUserDataApi(api).unmarkFavoriteItem({ userId, itemId: track.Id });
            }
        } catch {
            setTrackFavorites(prev => ({ ...prev, [track.Id!]: currentFav }));
        }
    };

    const handlePlayEpisode = (episode: BaseItemDto) => {
        if (episode.Id) {
            const epProgress = getPlaybackPercentage(episode);
            playMediaItem(episode, {
                startPositionTicks: epProgress > 0 ? episode.UserData?.PlaybackPositionTicks || 0 : 0
            });
        }
    };

    const currentFavorite = isFav !== null ? isFav : Boolean(item.UserData?.IsFavorite);

    const handleToggleFavorite = async () => {
        if (!api || !userId || !item.Id) return;
        const nextFav = !currentFavorite;
        setIsFav(nextFav);
        try {
            if (nextFav) {
                await getUserDataApi(api).markFavoriteItem({ userId, itemId: item.Id });
            } else {
                await getUserDataApi(api).unmarkFavoriteItem({ userId, itemId: item.Id });
            }
        } catch {
            setIsFav(!nextFav);
        }
    };

    const currentPlayed = isPlayed !== null ? isPlayed : Boolean(item.UserData?.Played);

    const handleTogglePlayed = async () => {
        if (!api || !userId || !item.Id) return;
        const nextPlayed = !currentPlayed;
        setIsPlayed(nextPlayed);
        try {
            if (nextPlayed) {
                await getUserDataApi(api).markPlayedItem({ userId, itemId: item.Id });
            } else {
                await getUserDataApi(api).markUnplayedItem({ userId, itemId: item.Id });
            }
        } catch {
            setIsPlayed(!nextPlayed);
        }
    };

    const handlePlayTrailer = () => {
        if (localTrailer) {
            playMediaItem(localTrailer, { startPositionTicks: 0 });
        } else if (trailerUrl) {
            window.open(trailerUrl, '_blank', 'noopener,noreferrer');
        }
    };

    const handleRemoveFromContinue = async () => {
        if (!item?.Id) return;
        if (item.Type === BaseItemKind.Episode && item.SeriesId) {
            setShowRemovePrompt(true);
            return;
        }
        await executeRemove(item.Type === BaseItemKind.Series ? 'series' : 'episode');
    };

    const executeRemove = async (mode: 'episode' | 'series') => {
        if (!item?.Id) return;
        setShowRemovePrompt(false);
        setIsRemovedFromContinue(true);
        await removeFromContinueWatching(api, userId, item, mode);
        queryClient.invalidateQueries({ queryKey: ['KhyloHome', 'Resume'] });
        queryClient.invalidateQueries({ queryKey: ['KhyloHome', 'NextUp'] });
        queryClient.invalidateQueries({ queryKey: ['KhyloLibraryContinue'] });
        queryClient.invalidateQueries({ queryKey: ['KhyloItemDetails', itemId] });
    };

    const handleRemoveSeriesFromContinue = async () => {
        if (!seriesNextUp?.Id) return;
        setIsRemovedFromContinue(true);
        await removeFromContinueWatching(api, userId, { ...seriesNextUp, SeriesId: seriesNextUp.SeriesId ?? item.Id }, 'series');
        void queryClient.invalidateQueries({ queryKey: ['KhyloHome', 'Resume'] });
        void queryClient.invalidateQueries({ queryKey: ['KhyloHome', 'NextUp'] });
        void queryClient.invalidateQueries({ queryKey: ['KhyloLibraryContinue'] });
        void queryClient.invalidateQueries({ queryKey: ['KhyloSeriesNextUp'] });
        void queryClient.invalidateQueries({ queryKey: ['KhyloSeasonEpisodes'] });
    };

    const handleRemoveEpisodeItem = async (ep: BaseItemDto) => {
        if (!ep.Id) return;
        setRemovedEpisodeIds(prev => new Set(prev).add(ep.Id!));
        await removeFromContinueWatching(api, userId, ep, 'episode');
        queryClient.invalidateQueries({ queryKey: ['KhyloHome', 'Resume'] });
        queryClient.invalidateQueries({ queryKey: ['KhyloHome', 'NextUp'] });
        queryClient.invalidateQueries({ queryKey: ['KhyloLibraryContinue'] });
    };

    let playLabel = isResume ? 'Resume' : 'Play';
    if (isAudioBook) playLabel = isResume ? 'Resume listening' : 'Listen';
    else if (isBook) playLabel = isResume ? 'Resume reading' : 'Read';
    else if (playEpisode?.IndexNumber != null) {
        playLabel = `${isEpisodeStarted ? 'Resume' : 'Play'} S${playEpisode.ParentIndexNumber ?? 1} · E${playEpisode.IndexNumber}`;
    }
    const PlayIcon = isAudioBook ? HeadsetIcon : isBook ? MenuBookIcon : PlayArrowIcon;

    const usesHeart = isMusic || isAudioBook;
    const listName = usesHeart ? 'favorites' : isLiterature ? 'reading list' : 'watchlist';
    const listLabel = currentFavorite ? `In your ${listName}. Click to remove` : `Add to your ${listName}`;
    const ListIcon = usesHeart ? (currentFavorite ? FavoriteIcon : FavoriteBorderIcon) : (currentFavorite ? BookmarkIcon : BookmarkBorderIcon);
    const doneWord = isAudioBook ? 'finished' : isBook ? 'read' : 'watched';
    const playedLabel = currentPlayed ? `Marked as ${doneWord}. Click to undo` : `Mark as ${doneWord}`;
    const canRemoveFromContinue = isSeries ? isEpisodeStarted || isRemovedFromContinue : !isMusic && (isResume || isRemovedFromContinue);
    const removeLabel = isRemovedFromContinue ? 'Removed from Continue watching' : 'Remove from Continue watching';

    const author = item.Artists?.[0] || item.SeriesName;
    const artist = item.AlbumArtist || item.Artists?.[0];

    /** One of the round buttons; each names itself when you point at it */
    const tool = (label: string, icon: ReactElement, onClick: () => void, active = false) => (
        <KhyloButton key={label} variant='icon' size='lg' icon={icon} active={active} title={label} aria-label={label} onClick={onClick} />
    );

    return (
        <div className={classNames('khylo-details', { 'khylo-details--compact': isCompact })}>
            {!isCompact && (
                <div className='khylo-details__art' aria-hidden='true'>
                    <img src={heroUrl!} alt='' />
                </div>
            )}

            <header className='khylo-details__top'>
                {isCompact && (
                    <div className={classNames('khylo-details__cover', { 'khylo-details__cover--square': isSquare })}>
                        {posterUrl ? <img src={posterUrl} alt='' /> : <span>{title}</span>}
                    </div>
                )}

                <div className='khylo-details__words'>
                    {isEpisode && item.SeriesName && (
                        <button type='button' className='khylo-details__parent' onClick={() => item.SeriesId && navigate(`/details?id=${item.SeriesId}`)}>
                            {item.SeriesName}
                        </button>
                    )}
                    {(isAlbum || isAudio) && !isAudioBook && artist && (
                        <button
                            type='button'
                            className='khylo-details__parent'
                            onClick={() => navigate(item.AlbumArtists?.[0]?.Id ? `/music?artistId=${item.AlbumArtists[0].Id}` : '/music')}
                        >
                            {artist}
                        </button>
                    )}

                    {logoUrl && !isEpisode ? (
                        <h1 className='khylo-details__logo'><img src={logoUrl} alt={title} onError={() => setLogoFailed(true)} /></h1>
                    ) : (
                        <h1 className='khylo-details__title'>{title}</h1>
                    )}
                    {isEpisode && item.IndexNumber != null && (
                        <p className='khylo-details__next'>{`Season ${item.ParentIndexNumber ?? 1}, episode ${item.IndexNumber}`}</p>
                    )}
                    {isLiterature && author && <p className='khylo-details__next'>{`By ${author}`}</p>}

                    {(facts.length > 0 || item.OfficialRating) && (
                        <div className='khylo-details__line'>
                            {item.OfficialRating && <span className='khylo-details__rating'>{item.OfficialRating}</span>}
                            {facts.map(fact => <span key={String(fact)} className='khylo-details__dotted'>{fact}</span>)}
                        </div>
                    )}
                    {(badges.length > 0 || endsAt) && (
                        <div className='khylo-details__line khylo-details__line--small'>
                            {badges.map(badge => <span key={badge} className='khylo-details__badge'>{badge}</span>)}
                            {endsAt && <span>{endsAt}</span>}
                        </div>
                    )}
                    {item.Genres && item.Genres.length > 0 && (
                        <div className='khylo-details__genres'>{item.Genres.slice(0, 4).join('  •  ')}</div>
                    )}
                    {playEpisode && <p className='khylo-details__next'>{getCardLine(playEpisode)}</p>}
                    {item.Taglines?.[0] && <p className='khylo-details__tagline'>{item.Taglines[0]}</p>}
                    {item.Overview && (
                        <div className='khylo-details__story'>
                            <div
                                className={classNames('khylo-details__overview', { 'khylo-details__overview--open': isOverviewOpen || !isLongOverview })}
                                dangerouslySetInnerHTML={{ __html: overviewHtml(item.Overview) }}
                            />
                            {isLongOverview && (
                                <button type='button' onClick={() => setIsOverviewOpen(open => !open)} aria-expanded={isOverviewOpen}>
                                    {isOverviewOpen ? 'Less' : 'More'}
                                </button>
                            )}
                        </div>
                    )}
                    {credits && <p className='khylo-details__credits'>{credits}</p>}

                    <div className='khylo-details__buttons'>
                        {!(isBoxSet && collectionChildren?.length === 0) && (
                            <KhyloButton variant='primary' size='lg' icon={<PlayIcon />} onClick={handlePlay}>{playLabel}</KhyloButton>
                        )}
                        {isResume && !isSeries && !isMusic && !isLiterature && (
                            <KhyloButton variant='secondary' size='lg' onClick={() => playMediaItem(item, { startPositionTicks: 0 })}>Start over</KhyloButton>
                        )}
                        {isAlbum && (
                            <KhyloButton
                                variant='secondary'
                                size='lg'
                                icon={<ShuffleIcon />}
                                onClick={() => playMediaItem(albumTracks?.[0] ?? item, { items: albumTracks?.length ? albumTracks : undefined, shuffle: true })}
                            >
                                Shuffle
                            </KhyloButton>
                        )}
                        {isAudio && !isAudioBook && item.AlbumId && (
                            <KhyloButton variant='secondary' size='lg' icon={<AlbumOutlinedIcon />} onClick={() => navigate(`/details?id=${item.AlbumId}`)}>Go to album</KhyloButton>
                        )}
                        {isPlaylist && item.Id && (
                            <KhyloButton variant='secondary' size='lg' onClick={() => openPlaylistEditor({ items: [], id: item.Id, serverId: item.ServerId })}>Edit songs</KhyloButton>
                        )}
                        {isDisc && (
                            <KhyloButton variant='secondary' size='lg' icon={<AlbumOutlinedIcon />} onClick={() => setDiscMenuOpen(true)}>Disc menu</KhyloButton>
                        )}
                        {hasTrailer && (
                            <KhyloButton variant='secondary' size='lg' icon={<MovieCreationOutlinedIcon />} onClick={handlePlayTrailer}>Trailer</KhyloButton>
                        )}

                        {!isMusic && !isBoxSet && !isPlaylist && tool(playedLabel, <CheckIcon />, () => void handleTogglePlayed(), currentPlayed)}
                        {tool(listLabel, <ListIcon />, () => void handleToggleFavorite(), currentFavorite)}
                        {isCollectable && tool('Add to a collection', <LibraryAddOutlinedIcon />, () => setCollectionDialog('add'))}
                        {canEditCollection && tool('Rename this collection', <EditOutlinedIcon />, () => setCollectionDialog('rename'))}
                        {canEditCollection && tool('Delete this collection', <DeleteOutlineIcon />, () => setIsDeleteCollectionOpen(true))}
                        {canRemoveFromContinue && tool(
                            removeLabel,
                            isRemovedFromContinue ? <PlaylistAddCheckIcon /> : <CloseIcon />,
                            () => void (isSeries ? handleRemoveSeriesFromContinue() : handleRemoveFromContinue())
                        )}
                        {user?.Policy?.IsAdministrator && item.Id && tool('Edit details and artwork', <TuneIcon />, () => openMetadataEditor(item.Id!))}
                    </div>

                    {isResume && !isSeries && (
                        <div className='khylo-details__progress'>
                            <span><span style={{ width: `${progress}%` }} /></span>
                            {remainingTime || `${Math.round(progress)}%`}
                        </div>
                    )}
                </div>
            </header>

            <div className='khylo-details__sections'>
                {isSeries && seasons && seasons.length > 0 && (
                    <section className='khylo-details__section' aria-label='Episodes'>
                        <h2>Episodes</h2>
                        <SeasonPicker seasons={seasons} current={activeSeasonId} onPick={setSelectedSeasonId} />
                        {episodes?.length === 0 && <p className='khylo-details__empty'>Nothing in this season yet.</p>}
                        <div className='khylo-details__episodes'>
                            {episodes?.map(episode => (
                                <EpisodeRow
                                    key={episode.Id}
                                    episode={episode}
                                    isInProgress={getPlaybackPercentage(episode) > 0 && !removedEpisodeIds.has(episode.Id!)}
                                    onPlay={handlePlayEpisode}
                                    onRemoveFromContinue={ep => void handleRemoveEpisodeItem(ep)}
                                />
                            ))}
                        </div>
                    </section>
                )}

                {(isBoxSet || isPlaylist) && collectionChildren && (
                    <section className='khylo-details__section' aria-label={isBoxSet ? 'In this collection' : 'In this playlist'}>
                        <h2>
                            {isBoxSet ? 'In this collection' : 'In this playlist'}
                            {collectionChildren.length > 0 && <small>{`${collectionChildren.length} ${collectionChildren.length === 1 ? 'title' : 'titles'}`}</small>}
                        </h2>
                        {collectionChildren.length === 0 && (
                            <p className='khylo-details__empty'>
                                {isBoxSet ? 'Nothing in it yet. Open any movie or show and choose Add to a collection.' : 'Nothing in it yet.'}
                            </p>
                        )}
                        <div className='khylo-details__grid'>
                            {collectionChildren.map(child => (
                                <div key={child.Id} className='khylo-details__member'>
                                    <KhyloMediaCard item={child} variant={child.Type === BaseItemKind.Audio ? 'square' : 'poster'} />
                                    {canEditCollection && child.Id && (
                                        <button
                                            type='button'
                                            onClick={() => { handleRemoveFromCollection(child.Id!).catch(() => undefined); }}
                                            aria-label={`Take ${child.Name ?? 'this title'} out of this collection`}
                                            title='Take out of this collection'
                                        >
                                            <CloseIcon />
                                        </button>
                                    )}
                                </div>
                            ))}
                        </div>
                    </section>
                )}

                {(isAlbum || isAudioBook || isPodcast) && albumTracks && albumTracks.length > 0 && (
                    <section className='khylo-details__section' aria-label={trackHeading}>
                        <h2>{trackHeading}<small>{albumTracks.length}</small></h2>
                        <div className='khylo-tracks'>
                            {albumTracks.map((track, i) => {
                                // Episodes show when they came out instead of an artist
                                const line = isPodcast ?
                                    (track.PremiereDate ? new Date(track.PremiereDate).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '') :
                                    track.Artists?.[0] || track.AlbumArtist;
                                const isLiked = trackFavorites[track.Id!] ?? Boolean(track.UserData?.IsFavorite);
                                return (
                                    <div
                                        key={track.Id || i}
                                        className='khylo-tracks__row'
                                        role='button'
                                        tabIndex={0}
                                        aria-label={`Play ${track.Name ?? ''}`}
                                        onClick={() => handlePlayTrack(track, i)}
                                        onKeyDown={e => {
                                            if (e.key === 'Enter' && e.target === e.currentTarget) handlePlayTrack(track, i);
                                        }}
                                    >
                                        <span className='khylo-tracks__number'>
                                            <span>{isPodcast ? i + 1 : track.IndexNumber ?? i + 1}</span>
                                            <PlayArrowIcon />
                                        </span>
                                        <span className='khylo-tracks__name'>
                                            <strong>{track.Name}</strong>
                                            {line && <small>{line}</small>}
                                        </span>
                                        <button
                                            type='button'
                                            className={classNames('khylo-tracks__like', { 'khylo-tracks__like--on': isLiked })}
                                            onClick={e => void handleToggleTrackFavorite(e, track)}
                                            aria-pressed={isLiked}
                                            aria-label={isLiked ? 'Remove from favorites' : 'Add to favorites'}
                                        >
                                            {isLiked ? <FavoriteIcon /> : <FavoriteBorderIcon />}
                                        </button>
                                        <span className='khylo-tracks__time'>{formatTicksToTrackTime(track.RunTimeTicks)}</span>
                                    </div>
                                );
                            })}
                        </div>
                    </section>
                )}

                <PeopleRow item={item} title={peopleHeading} />
                <KhyloContentRail title='Trailers & extras' items={extras} variant='wide' onItemClick={extra => playMediaItem(extra, { startPositionTicks: 0 })} />
                <KhyloContentRail title={isMusic ? 'You might also like' : 'More like this'} items={similarItems} variant={isMusic ? 'square' : 'poster'} />
                <TitleFacts item={item} />
            </div>

            <Dialog open={showRemovePrompt} onClose={() => setShowRemovePrompt(false)} maxWidth='xs' fullWidth>
                <DialogTitle>Remove from Continue watching</DialogTitle>
                <DialogContent>Take off just this episode, or the whole show?</DialogContent>
                <DialogActions>
                    <KhyloButton variant='ghost' onClick={() => setShowRemovePrompt(false)}>Cancel</KhyloButton>
                    <KhyloButton variant='secondary' onClick={() => void executeRemove('series')}>The whole show</KhyloButton>
                    <KhyloButton variant='primary' onClick={() => void executeRemove('episode')}>This episode</KhyloButton>
                </DialogActions>
            </Dialog>

            {collectionDialog && (
                <KhyloCollectionDialog
                    open
                    mode={collectionDialog}
                    onClose={() => setCollectionDialog(null)}
                    itemId={item.Id ?? undefined}
                    itemName={item.Name ?? undefined}
                    collectionId={item.Id ?? undefined}
                    collectionName={item.Name ?? undefined}
                />
            )}

            <ConfirmDialog
                open={isDeleteCollectionOpen}
                title='Delete collection'
                text={`Delete "${item.Name ?? 'this collection'}"? The titles in it stay in your library.`}
                onCancel={() => setIsDeleteCollectionOpen(false)}
                onConfirm={() => { handleDeleteCollection().catch(() => undefined); }}
                confirmButtonColor='error'
                confirmButtonText='Delete'
            />
            {discMenuOpen && <KhyloDiscMenu item={item} returning={discReturn} onClose={closeDiscMenu} />}
        </div>
    );
};
