import React, { useState, useMemo, useEffect, type CSSProperties, type FC } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import AddIcon from '@mui/icons-material/Add';
import CheckIcon from '@mui/icons-material/Check';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import PhotoSizeSelectLargeIcon from '@mui/icons-material/PhotoSizeSelectLarge';

import { CollectionType } from '@khylo/sdk/lib/generated-client/models/collection-type';
import { BaseItemKind } from '@khylo/sdk/lib/generated-client/models/base-item-kind';
import type { BaseItemDto } from '@khylo/sdk/lib/generated-client/models/base-item-dto';
import { ItemSortBy } from '@khylo/sdk/lib/generated-client/models/item-sort-by';
import { SortOrder } from '@khylo/sdk/lib/generated-client/models/sort-order';
import { ItemFields } from '@khylo/sdk/lib/generated-client/models/item-fields';
import { getLibraryApi } from '@khylo/sdk/lib/utils/api/library-api';
import { getUserDataApi } from '@khylo/sdk/lib/utils/api/user-data-api';

import { useApi } from 'hooks/useApi';
import toast from 'components/toast/toast';
import { KhyloContentRail } from '../media/KhyloContentRail';
import { KhyloMediaCard, type KhyloCardVariant } from '../media/KhyloMediaCard';
import { KhyloSkeleton } from '../ui/KhyloSkeleton';
import { KhyloButton } from '../ui/KhyloButton';
import { KhyloSegment } from '../ui/KhyloSegment';
import { refreshLibraries } from '../shell/useLibraryAutoRefresh';
import { KhyloCollectionDialog } from '../collections/KhyloCollectionDialog';
import { COLLECTION_QUERY_KEYS, deleteCollection } from '../collections/collectionsApi';
import ConfirmDialog from 'components/ConfirmDialog';
import { collapseBookParts, getPlaybackPercentage } from '../media/mediaUtils';
import { KhyloCategoryTile, hasWidePicture } from './KhyloCategoryTile';
import { useGrowingList } from './useGrowingList';
import './KhyloLibraryBrowser.scss';

export interface KhyloLibraryBrowserProps {
    type: CollectionType;
    parentId?: string | null;
    titleOverride?: string;
}

type Tab = 'library' | 'categories' | 'authors' | 'collections';
type Filter = 'all' | 'unwatched' | 'resume' | 'favorites';
type SortOption = 'name' | 'added' | 'release' | 'rating' | 'played' | 'random';

const SORTS: { id: SortOption; label: string }[] = [
    { id: 'name', label: 'Name' },
    { id: 'added', label: 'Date added' },
    { id: 'release', label: 'Release date' },
    { id: 'rating', label: 'Rating' },
    { id: 'played', label: 'Last played' },
    { id: 'random', label: 'Random' }
];

const POSTER_SIZE_KEY = 'khylo_poster_size';
const readPosterSize = () => {
    const saved = Number(localStorage.getItem(POSTER_SIZE_KEY));
    return saved >= 110 && saved <= 240 ? saved : 170;
};

const SKELETONS = Array.from({ length: 18 }, (_, i) => i);

const dateOf = (value?: string | null) => (value ? new Date(value).getTime() : 0);
const byName = (a: BaseItemDto, b: BaseItemDto) => (a.SortName || a.Name || '').localeCompare(b.SortName || b.Name || '', undefined, { numeric: true });
const releaseOf = (item: BaseItemDto) => (item.PremiereDate ? dateOf(item.PremiereDate) : item.ProductionYear ? Date.UTC(item.ProductionYear, 0) : 0);

/** The same shuffled place for a title while the page is open, so a refresh doesn't deal the cards again */
const shuffledPlace = (id: string, seed: number) => {
    let h = seed;
    for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
    return h >>> 0;
};

const BROWSE_ITEM_FIELDS = [
    ItemFields.PrimaryImageAspectRatio,
    ItemFields.Overview,
    ItemFields.Genres,
    // Both are needed to sort by name and by date added
    ItemFields.SortName,
    ItemFields.DateCreated,
    ItemFields.ChildCount,
    ItemFields.CumulativeRunTimeTicks,
    ItemFields.Taglines,
    ItemFields.Width,
    ItemFields.Height,
    ItemFields.CanDelete
];

// Cast lists are big; only book pages need them (to find authors and narrators)
const BOOK_BROWSE_ITEM_FIELDS = [ ...BROWSE_ITEM_FIELDS, ItemFields.People ];

export const KhyloLibraryBrowser: FC<KhyloLibraryBrowserProps> = ({
    type,
    parentId,
    titleOverride
}) => {
    const { api, user } = useApi();
    const queryClient = useQueryClient();
    // The collection waiting on "Delete?" confirmation
    const [ collectionToDelete, setCollectionToDelete ] = useState<BaseItemDto | null>(null);
    const userId = user?.Id;

    const navigate = useNavigate();
    const [ isNewCollectionOpen, setIsNewCollectionOpen ] = useState(false);
    const [ sortAnchor, setSortAnchor ] = useState<HTMLElement | null>(null);
    const [ posterSize, setPosterSize ] = useState(readPosterSize);
    const [ selected, setSelected ] = useState<Set<string>>(() => new Set());
    const [ isApplying, setIsApplying ] = useState(false);
    const [ shuffleSeed, setShuffleSeed ] = useState(() => Math.floor(Math.random() * 2 ** 31));

    // Where you are in the library lives in the address, so Back goes from a category to the categories
    const [ searchParams, setSearchParams ] = useSearchParams();
    const genre = searchParams.get('genre');
    const askedTab = searchParams.get('tab') as Tab | null;
    const askedFilter = searchParams.get('filter') as Filter | null;
    const sort = SORTS.find(s => s.id === searchParams.get('sort')) ?? SORTS[0];

    const go = (changes: Record<string, string | null>, replace = false) => setSearchParams(prev => {
        const next = new URLSearchParams(prev);
        for (const [ key, value ] of Object.entries(changes)) {
            if (value === null) next.delete(key);
            else next.set(key, value);
        }
        return next;
    }, { replace });

    // 0. Fetch Library info by parentId to dynamically get actual library title and category
    const { data: libraryInfo } = useQuery({
        queryKey: ['KhyloLibraryInfo', parentId, userId],
        queryFn: async () => {
            if (!api || !parentId) return null;
            try {
                const res = await getLibraryApi(api).getItem({
                    itemId: parentId,
                    userId: userId || undefined
                });
                return res.data;
            } catch {
                return null;
            }
        },
        enabled: Boolean(api && parentId)
    });

    const libName = libraryInfo?.Name || '';
    const libNameLower = libName.toLowerCase();
    const libCollectionType = String(libraryInfo?.CollectionType || '').toLowerCase();
    const typeStr = String(type || '').toLowerCase();

    // The library's own type decides how it's shown; the page it was opened from only fills in until it's known
    const domain = libCollectionType || typeStr;
    const looksLiterary = domain === 'books' || domain === 'unknown' || domain === '';

    const isAudiobooks = domain === 'audiobooks'
        || (looksLiterary && (libNameLower.includes('audiobook') || libNameLower.includes('audio book')));

    const isMovies = domain === 'movies';
    const isShows = domain === 'tvshows';
    const isCollections = domain === 'boxsets';
    const isPlaylists = domain === 'playlists';
    const isMusic = domain === 'music';
    const isComics = domain === 'comics' || (looksLiterary && (libNameLower.includes('comic') || libNameLower.includes('manga')));
    const isPodcasts = domain === 'podcasts';
    const isBooks = domain === 'books' && !isAudiobooks && !isComics;

    const isLiterature = isAudiobooks || isBooks || isComics;
    const isEbooks = isBooks && !libNameLower.includes('comic');
    const isMusicVideos = domain === 'musicvideos';
    const isHomevideos = domain === 'homevideos';
    const isPhotos = domain === 'photos';
    const isPhotosDomain = isPhotos;

    const defaultTitle = isMovies
        ? 'Movies'
        : isShows
            ? 'Television'
            : isMusic
                ? 'Music'
                : isAudiobooks
                    ? 'Audiobooks'
                    : isComics
                        ? 'Comics & Manga'
                        : isPodcasts
                            ? 'Podcasts'
                            : isBooks
                            ? 'Books & Ebooks'
                            : isMusicVideos
                                ? 'Music Videos'
                                : isHomevideos
                                    ? 'Home Videos'
                                    : isPhotosDomain
                                        ? 'Photos'
                                        : isCollections
                                            ? 'Collections'
                                            : isPlaylists
                                                ? 'Playlists'
                                                : 'Library';

    const pageTitle = titleOverride || libName || defaultTitle;

    // Categories belong to a catalog: collections and playlists are things people put together themselves
    const hasCategories = !isCollections && !isPlaylists;
    const hasAuthors = isBooks || isAudiobooks;
    let tab: Tab = 'library';
    if (askedTab === 'categories' && hasCategories) tab = 'categories';
    else if (askedTab === 'authors' && hasAuthors) tab = 'authors';
    else if (askedTab === 'collections' && isMovies) tab = 'collections';
    const showsCollections = isCollections || tab === 'collections';

    const cardVariant: KhyloCardVariant = showsCollections ? 'collection'
        : (isPlaylists || isMusic || isPodcasts) ? 'square'
        : (isBooks || isAudiobooks || isEbooks || isComics || isLiterature) ? 'book'
        : (isMusicVideos || isHomevideos) ? 'wide'
        : isPhotosDomain ? 'photo'
        : 'poster';

    const skeletonRatio = showsCollections ? 'wide'
        : (isPlaylists || isMusic || isPodcasts) ? '1:1'
        : (isBooks || isAudiobooks || isEbooks || isComics || isLiterature) ? '2:3'
        : (isMusicVideos || isHomevideos || isPhotosDomain) ? '16:9'
        : '2:3';

    // 1. Fetch All Items in this Library (to extract genres directly from metadata and power discovery rails)
    const { data: allItemsData, isLoading: isAllItemsLoading } = useQuery({
        queryKey: ['KhyloLibraryAllItems', type, parentId, userId, libCollectionType],
        queryFn: async () => {
            if (!api) return [];
            const includeItemTypes = isMovies
                ? [BaseItemKind.Movie]
                : isShows
                    ? [BaseItemKind.Series]
                    : isMusic
                        ? [BaseItemKind.MusicAlbum, BaseItemKind.MusicArtist]
                        : isAudiobooks
                            ? [BaseItemKind.AudioBook, BaseItemKind.Book, BaseItemKind.Audio]
                            : isComics
                                // Comic archives are their own type on the server
                                ? ['Comic' as BaseItemKind, BaseItemKind.Book]
                                : isPodcasts
                                    ? ['Podcast' as BaseItemKind]
                                    : isBooks
                                ? [BaseItemKind.Book, BaseItemKind.AudioBook]
                                : isMusicVideos
                                    ? [BaseItemKind.MusicVideo]
                                    : isHomevideos
                                        ? [BaseItemKind.Video, BaseItemKind.Photo]
                                        : isPhotosDomain
                                            ? [BaseItemKind.Photo]
                                            : isCollections
                                                ? [BaseItemKind.BoxSet]
                                                : isPlaylists
                                                    ? [BaseItemKind.Playlist]
                                                    : undefined;

            const res = await getLibraryApi(api).getItems({
                userId: userId || undefined,
                parentId: parentId || undefined,
                includeItemTypes,
                recursive: true,
                fields: (isBooks || isAudiobooks) ? BOOK_BROWSE_ITEM_FIELDS : BROWSE_ITEM_FIELDS,
                // One of each image is all the cards and hero use
                imageTypeLimit: 1
            });
            const rawItems = (res.data.Items || []).filter(item => {
                const typeStr = String(item.Type);
                return typeStr !== 'Folder' && typeStr !== 'CollectionFolder' && typeStr !== 'UserView';
            });
            if (isBooks || isAudiobooks || isEbooks || isComics || isLiterature) {
                return collapseBookParts(rawItems);
            }
            return rawItems;
        },
        enabled: Boolean(api)
    });

    const libraryItems = useMemo(() => allItemsData ?? [], [allItemsData]);

    // The collections, offered beside the movies
    const { data: movieCollections, isLoading: isCollectionsLoading } = useQuery({
        queryKey: ['KhyloLibraryCollections', userId],
        queryFn: async () => {
            const res = await getLibraryApi(api!).getItems({
                userId,
                includeItemTypes: [BaseItemKind.BoxSet],
                recursive: true,
                fields: BROWSE_ITEM_FIELDS,
                imageTypeLimit: 1
            });
            return res.data.Items || [];
        },
        enabled: Boolean(api && userId && isMovies)
    });

    // The categories, each fronted by one of its best titles. No title fronts two of them unless it has to.
    const categories = useMemo(() => {
        if (!hasCategories) return [];
        const byGenre = new Map<string, BaseItemDto[]>();
        for (const item of libraryItems) {
            for (const name of new Set(item.Genres?.map(g => g.trim()).filter(Boolean))) {
                const list = byGenre.get(name);
                if (list) list.push(item);
                else byGenre.set(name, [ item ]);
            }
        }
        const used = new Set<string>();
        return Array.from(byGenre, ([ name, items ]) => ({
            name,
            count: items.length,
            candidates: items.filter(hasWidePicture).sort((a, b) => (b.CommunityRating || 0) - (a.CommunityRating || 0)).slice(0, 12)
        }))
            // The categories with the least to choose from pick first
            .sort((a, b) => a.candidates.length - b.candidates.length)
            .map(({ name, count, candidates }) => {
                const feature = candidates.find(c => !used.has(c.Id!)) ?? candidates[0];
                if (feature?.Id) used.add(feature.Id);
                return { name, count, feature };
            })
            .sort((a, b) => a.name.localeCompare(b.name));
    }, [libraryItems, hasCategories]);

    // Books and audiobooks: who wrote or read them, the ones with the most first
    const authors = useMemo(() => {
        if (!hasAuthors) return [];
        const byAuthor = new Map<string, Set<BaseItemDto>>();
        for (const item of libraryItems) {
            const names = [ ...(item.Artists ?? []), item.AlbumArtist ];
            for (const person of item.People ?? []) {
                const role = person.Role?.toLowerCase() ?? '';
                if (person.Type === 'Writer' || person.Type === 'Author' || role.includes('narrat') || role.includes('author')) names.push(person.Name);
            }
            for (const raw of names) {
                const name = raw?.trim();
                if (!name) continue;
                if (!byAuthor.has(name)) byAuthor.set(name, new Set());
                byAuthor.get(name)!.add(item);
            }
        }
        return Array.from(byAuthor, ([ name, items ]) => ({ name, items: [ ...items ] }))
            .sort((a, b) => b.items.length - a.items.length || a.name.localeCompare(b.name));
    }, [libraryItems, hasAuthors]);

    // "In progress" only means something for what you start and finish in one go: a show is never part-watched to the server
    const done = hasAuthors || isComics ? (isAudiobooks ? 'Not finished' : 'Not read') : 'Not watched';
    const filters: { id: Filter; label: string }[] = [
        { id: 'all', label: 'All' },
        ...(showsCollections || isPlaylists || isPhotos || isPodcasts ? [] : [{ id: 'unwatched' as const, label: done }]),
        ...(showsCollections || isPlaylists || isPhotos || isPodcasts || isShows ? [] : [{ id: 'resume' as const, label: 'In progress' }]),
        { id: 'favorites', label: 'Favorites' }
    ];
    const filter = filters.find(f => f.id === askedFilter)?.id ?? 'all';

    const gridItems = useMemo(() => {
        const pool = tab === 'collections' ? movieCollections ?? [] : libraryItems;
        const list = pool.filter(item => {
            if (genre && !item.Genres?.some(g => g.trim() === genre)) return false;
            if (filter === 'unwatched') return !item.UserData?.Played;
            if (filter === 'resume') return getPlaybackPercentage(item) > 0 && !item.UserData?.Played;
            if (filter === 'favorites') return Boolean(item.UserData?.IsFavorite);
            return true;
        });
        const order: Record<SortOption, (a: BaseItemDto, b: BaseItemDto) => number> = {
            name: byName,
            added: (a, b) => dateOf(b.DateCreated) - dateOf(a.DateCreated) || byName(a, b),
            release: (a, b) => releaseOf(b) - releaseOf(a) || byName(a, b),
            rating: (a, b) => (b.CommunityRating || 0) - (a.CommunityRating || 0) || byName(a, b),
            played: (a, b) => dateOf(b.UserData?.LastPlayedDate) - dateOf(a.UserData?.LastPlayedDate) || byName(a, b),
            random: (a, b) => shuffledPlace(a.Id!, shuffleSeed) - shuffledPlace(b.Id!, shuffleSeed)
        };
        return list.sort(order[sort.id]);
    }, [tab, movieCollections, libraryItems, genre, filter, sort.id, shuffleSeed]);

    const place = [ parentId, tab, genre, filter, sort.id ].join('|');
    const { shown, endRef } = useGrowingList(gridItems, place);
    const { shown: shownAuthors, endRef: authorsEndRef } = useGrowingList(authors, place, 8);

    // A selection belongs to the list it was made in
    useEffect(() => setSelected(new Set()), [place]);

    const toggleSelected = (item: BaseItemDto) => setSelected(prev => {
        const next = new Set(prev);
        if (!next.delete(item.Id!)) next.add(item.Id!);
        return next;
    });

    useEffect(() => {
        if (selected.size === 0) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                setSelected(new Set());
            } else if (e.key === 'a' && (e.ctrlKey || e.metaKey) && !(e.target instanceof HTMLInputElement)) {
                e.preventDefault();
                setSelected(new Set(gridItems.map(item => item.Id!)));
            }
        };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [selected.size, gridItems]);

    const applyToSelection = async (action: 'watched' | 'unwatched' | 'favorite') => {
        if (!api || !userId) return;
        const userData = getUserDataApi(api);
        const change = (itemId: string) => {
            if (action === 'watched') return userData.markPlayedItem({ userId, itemId });
            if (action === 'unwatched') return userData.markUnplayedItem({ userId, itemId });
            return userData.markFavoriteItem({ userId, itemId });
        };
        setIsApplying(true);
        const ids = [ ...selected ];
        let failed = 0;
        // A few at a time, so a big selection doesn't swamp the server
        for (let i = 0; i < ids.length; i += 6) {
            const results = await Promise.allSettled(ids.slice(i, i + 6).map(change));
            failed += results.filter(r => r.status === 'rejected').length;
        }
        setIsApplying(false);
        setSelected(new Set());
        void refreshLibraries();
        if (failed > 0) toast(`${failed} of ${ids.length} couldn’t be changed. Please try again.`);
    };

    const resize = (size: number) => {
        setPosterSize(size);
        localStorage.setItem(POSTER_SIZE_KEY, String(size));
    };

    const tabs: { id: Tab; label: string }[] = [
        { id: 'library', label: 'Library' },
        ...(hasCategories ? [{ id: 'categories' as const, label: 'Categories' }] : []),
        ...(hasAuthors ? [{ id: 'authors' as const, label: 'Authors' }] : []),
        ...(isMovies && movieCollections?.length ? [{ id: 'collections' as const, label: 'Collections' }] : [])
    ];

    const isLoading = tab === 'collections' ? isCollectionsLoading : isAllItemsLoading;
    const isGrid = tab === 'library' || tab === 'collections';
    const isWide = cardVariant === 'collection' || cardVariant === 'wide' || cardVariant === 'photo';
    const count = tab === 'categories' ? categories.length : tab === 'authors' ? authors.length : gridItems.length;
    const countWords: Record<Tab, [string, string]> = {
        library: [ 'title', 'titles' ],
        collections: [ 'collection', 'collections' ],
        categories: [ 'category', 'categories' ],
        authors: [ 'name', 'names' ]
    };
    const canMarkWatched = filters.some(f => f.id === 'unwatched');

    let emptyTitle = 'Nothing here yet';
    let emptyText = 'New titles show up here by themselves once they’re in the library.';
    if (filter !== 'all') {
        emptyTitle = 'Nothing matches this filter';
        emptyText = 'Choose All to see everything.';
    } else if (showsCollections) {
        emptyTitle = 'No collections yet';
        emptyText = 'Group movies and shows your way: choose New collection, or open any movie or show and choose Add to a collection. Only you see the collections you make.';
    } else if (isPlaylists) {
        emptyTitle = 'No playlists yet';
        emptyText = 'Playlists you make show up here.';
    } else if (tab === 'categories') {
        emptyText = 'The titles in this library have no categories yet.';
    } else if (tab === 'authors') {
        emptyText = 'The books in this library don’t say who wrote them yet.';
    }

    return (
        <div className='khylo-library' style={{ '--khylo-library-card': `${isWide ? Math.round(posterSize * 1.6) : posterSize}px` } as CSSProperties}>
            <header className='khylo-library__header'>
                <h1>{genre ?? pageTitle}</h1>
                {genre && (
                    <button type='button' className='khylo-library__from' onClick={() => go({ genre: null, tab: 'categories' })}>{pageTitle}</button>
                )}
                {!isLoading && count > 0 && (
                    <span className='khylo-library__count'>{`${count.toLocaleString()} ${countWords[tab][count === 1 ? 0 : 1]}`}</span>
                )}
                {!genre && tabs.length > 1 && (
                    <nav className='khylo-library__tabs' aria-label={pageTitle}>
                        {tabs.map(t => (
                            <button
                                key={t.id}
                                type='button'
                                className={t.id === tab ? 'khylo-library__tab--on' : undefined}
                                aria-current={t.id === tab ? 'page' : undefined}
                                onClick={() => go({ tab: t.id === 'library' ? null : t.id, filter: null })}
                            >
                                {t.label}
                            </button>
                        ))}
                    </nav>
                )}
            </header>

            {isGrid && (
                <div className='khylo-library__tools'>
                    <KhyloSegment options={filters} value={filter} onChange={id => go({ filter: id === 'all' ? null : id }, true)} label='Show' />
                    {showsCollections && (
                        <KhyloButton variant='primary' icon={<AddIcon />} onClick={() => setIsNewCollectionOpen(true)}>New collection</KhyloButton>
                    )}
                    <span className='khylo-library__space' />
                    <button
                        type='button'
                        className='khylo-library__sort'
                        onClick={e => setSortAnchor(e.currentTarget)}
                        aria-haspopup='menu'
                        aria-expanded={Boolean(sortAnchor)}
                    >
                        {`Sort: ${sort.label}`}
                        <ExpandMoreIcon />
                    </button>
                    <Menu anchorEl={sortAnchor} open={Boolean(sortAnchor)} onClose={() => setSortAnchor(null)} slotProps={{ paper: { sx: { minWidth: 190, mt: 0.5 } } }}>
                        {SORTS.map(s => (
                            <MenuItem
                                key={s.id}
                                selected={s.id === sort.id}
                                sx={{ gap: 2, justifyContent: 'space-between' }}
                                onClick={() => {
                                    setSortAnchor(null);
                                    if (s.id === 'random') setShuffleSeed(Math.floor(Math.random() * 2 ** 31));
                                    go({ sort: s.id === 'name' ? null : s.id }, true);
                                }}
                            >
                                {s.label}
                                {s.id === sort.id && <CheckIcon sx={{ fontSize: 17 }} />}
                            </MenuItem>
                        ))}
                    </Menu>
                    <label className='khylo-library__size' title='Picture size'>
                        <PhotoSizeSelectLargeIcon />
                        <input
                            type='range'
                            min={110}
                            max={240}
                            step={10}
                            value={posterSize}
                            onChange={e => resize(Number(e.target.value))}
                            style={{ '--filled': `${(posterSize - 110) / 1.3}%` } as CSSProperties}
                            aria-label='Picture size'
                        />
                    </label>
                </div>
            )}

            {isLoading && (
                <div className='khylo-library__grid'>
                    {SKELETONS.map(n => <KhyloSkeleton key={n} variant='card' aspectRatio={skeletonRatio} />)}
                </div>
            )}

            {!isLoading && isGrid && (
                <div className='khylo-library__grid'>
                    {shown.map(item => (
                        <KhyloMediaCard
                            key={item.Id}
                            item={item}
                            variant={cardVariant}
                            onDelete={showsCollections ? setCollectionToDelete : undefined}
                            onToggleSelect={showsCollections ? undefined : toggleSelected}
                            isSelected={selected.has(item.Id!)}
                            isSelecting={selected.size > 0}
                        />
                    ))}
                </div>
            )}
            {isGrid && <div ref={endRef} />}

            {!isLoading && tab === 'categories' && (
                <div className='khylo-library__categories'>
                    {categories.map(c => (
                        <KhyloCategoryTile
                            key={c.name}
                            name={c.name}
                            count={c.count}
                            feature={c.feature}
                            onOpen={() => {
                                go({ genre: c.name, tab: null, filter: null });
                                window.scrollTo({ top: 0 });
                            }}
                        />
                    ))}
                </div>
            )}

            {!isLoading && tab === 'authors' && (
                <div className='khylo-library__authors'>
                    {shownAuthors.map(a => <KhyloContentRail key={a.name} title={a.name} items={a.items} variant='book' />)}
                    <div ref={authorsEndRef} />
                </div>
            )}

            {!isLoading && count === 0 && (
                <div className='khylo-library__empty'>
                    <h2>{emptyTitle}</h2>
                    <p>{emptyText}</p>
                </div>
            )}

            {selected.size > 0 && (
                <div className='khylo-library__selection'>
                    <div role='toolbar' aria-label='Selected titles'>
                        <strong>{`${selected.size.toLocaleString()} selected`}</strong>
                        {canMarkWatched && <KhyloButton size='sm' disabled={isApplying} onClick={() => void applyToSelection('watched')}>{isBooks || isComics ? 'Mark as read' : isAudiobooks ? 'Mark as finished' : 'Mark as watched'}</KhyloButton>}
                        {canMarkWatched && <KhyloButton size='sm' disabled={isApplying} onClick={() => void applyToSelection('unwatched')}>{`Mark as ${done.toLowerCase()}`}</KhyloButton>}
                        <KhyloButton size='sm' disabled={isApplying} onClick={() => void applyToSelection('favorite')}>Add to favorites</KhyloButton>
                        <KhyloButton size='sm' variant='ghost' disabled={isApplying} onClick={() => setSelected(new Set(gridItems.map(item => item.Id!)))}>Select all</KhyloButton>
                        <KhyloButton size='sm' variant='ghost' disabled={isApplying} onClick={() => setSelected(new Set())}>Clear</KhyloButton>
                    </div>
                </div>
            )}

            <ConfirmDialog
                open={collectionToDelete !== null}
                title='Delete collection'
                text={`Delete "${collectionToDelete?.Name ?? 'this collection'}"? The titles in it stay in your library.`}
                onCancel={() => setCollectionToDelete(null)}
                onConfirm={() => {
                    const target = collectionToDelete;
                    setCollectionToDelete(null);
                    if (!api || !target?.Id) return;
                    deleteCollection(api, target.Id)
                        .then(() => Promise.all(COLLECTION_QUERY_KEYS.map(key => queryClient.invalidateQueries({ queryKey: [key] }))))
                        .then(() => queryClient.invalidateQueries())
                        .catch(err => console.error('[Collections] delete failed', err));
                }}
                confirmButtonColor='error'
                confirmButtonText='Delete'
            />

            {showsCollections && (
                <KhyloCollectionDialog
                    open={isNewCollectionOpen}
                    mode='create'
                    onClose={() => setIsNewCollectionOpen(false)}
                    onCreated={id => navigate(`/details?id=${id}`)}
                />
            )}
        </div>
    );
};
