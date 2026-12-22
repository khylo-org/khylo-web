import React, { useEffect, useLayoutEffect, useMemo, useRef, useState, type FC } from 'react';
import { useQuery } from '@tanstack/react-query';
import DOMPurify from 'dompurify';

import FavoriteIcon from '@mui/icons-material/Favorite';
import FavoriteBorderIcon from '@mui/icons-material/FavoriteBorder';
import MoreHorizIcon from '@mui/icons-material/MoreHoriz';
import SensorsIcon from '@mui/icons-material/Sensors';
import ShuffleIcon from '@mui/icons-material/Shuffle';

import type { BaseItemDto } from '@khylo/sdk/lib/generated-client/models/base-item-dto';
import { BaseItemKind } from '@khylo/sdk/lib/generated-client/models/base-item-kind';
import { ItemFields } from '@khylo/sdk/lib/generated-client/models/item-fields';
import { ItemSortBy } from '@khylo/sdk/lib/generated-client/models/item-sort-by';
import { SortOrder } from '@khylo/sdk/lib/generated-client/models/sort-order';
import { getLibraryApi } from '@khylo/sdk/lib/utils/api/library-api';

import { useApi } from 'hooks/useApi';
import { KmxTrackTable } from './KmxTrackTable';
import { MusicCard, MusicShelf } from './MusicCards';
import { MusicChip, MusicCover, MusicIconButton, MusicPlayButton } from './MusicKit';
import { openMusicMenu } from './MusicMenu';
import { MusicActions, MusicEmpty, MusicHeader, MusicPage, MusicSection } from './MusicPage';
import { getSimilarArtistsFor } from './khyloRadio';
import { musicArtUrl } from './musicArt';
import { useStickyMusicTitle } from './musicBarTitle';
import { albumPath, artistPath, useMusicGo } from './musicNav';
import { isPlayingFrom, musicControls, playMusic, useMusicStatus } from './musicPlayer';
import { popularOrder } from './musicRules';
import { useArtistRadio } from './useArtistRadio';
import { useFavorites } from './useFavorites';
import './MusicPages.scss';

const FIELDS = [ ItemFields.PrimaryImageAspectRatio, ItemFields.Overview, ItemFields.Genres, ItemFields.ChildCount, ItemFields.DateCreated ];

// Biographies from music sources often carry formatting: keep paragraphs and emphasis, nothing that could run or link out
const bioHtml = (text: string) => DOMPurify.sanitize(text.includes('<') ? text : text.replace(/\n/g, '<br>'), {
    ALLOWED_TAGS: [ 'p', 'br', 'em', 'i', 'b', 'strong' ],
    ALLOWED_ATTR: []
});

/** The About tile: their photo and the biography, four lines with "Read more". */
const AboutTile: FC<{ name: string; photo: string | null; overview: string }> = ({ name, photo, overview }) => {
    const textRef = useRef<HTMLDivElement>(null);
    const [ open, setOpen ] = useState(false);
    const [ long, setLong ] = useState(false);

    useLayoutEffect(() => {
        const el = textRef.current;
        if (el && !open) setLong(el.scrollHeight > el.clientHeight + 2);
    }, [ overview, open ]);

    return (
        <div className='mk-about'>
            <MusicCover src={photo} name={name} artist className='mk-about__photo' />
            <div className='mk-about__body'>
                <div ref={textRef} className={open ? 'mk-about__text is-open' : 'mk-about__text'} dangerouslySetInnerHTML={{ __html: bioHtml(overview) }} />
                {(long || open) && (
                    <button type='button' className='mk-textlink mk-about__more' onClick={() => setOpen(v => !v)}>{open ? 'Show less' : 'Read more'}</button>
                )}
            </div>
        </div>
    );
};

export interface KmxArtistPageProps {
    artistId: string;
}

/** An artist: their colours behind a round portrait, Popular, Albums, Appears on, Similar artists and About. */
export const KmxArtistPage: FC<KmxArtistPageProps> = ({ artistId }) => {
    const { api, user } = useApi();
    const userId = user?.Id;
    const go = useMusicGo();
    const favorites = useFavorites();
    const radio = useArtistRadio();
    const player = useMusicStatus();
    const [ showAllPopular, setShowAllPopular ] = useState(false);

    useEffect(() => {
        setShowAllPopular(false);
        window.scrollTo({ top: 0 });
    }, [ artistId ]);

    const { data: artist } = useQuery({
        queryKey: [ 'KhyloArtistDetails', artistId, userId ],
        queryFn: async () => (await getLibraryApi(api!).getItem({ userId, itemId: artistId })).data as BaseItemDto,
        enabled: Boolean(api)
    });

    const { data: albums } = useQuery({
        queryKey: [ 'KhyloArtistAlbums', artistId, userId ],
        queryFn: async () => (await getLibraryApi(api!).getItems({
            userId,
            albumArtistIds: [ artistId ],
            includeItemTypes: [ BaseItemKind.MusicAlbum ],
            recursive: true,
            fields: FIELDS,
            sortBy: [ ItemSortBy.PremiereDate, ItemSortBy.ProductionYear, ItemSortBy.SortName ],
            sortOrder: [ SortOrder.Descending ]
        })).data.Items ?? [],
        enabled: Boolean(api)
    });

    // Albums by someone else that they sing or play on
    const { data: appearsOn } = useQuery({
        queryKey: [ 'KhyloArtistAppearsOn', artistId, userId ],
        queryFn: async () => (await getLibraryApi(api!).getItems({
            userId,
            contributingArtistIds: [ artistId ],
            includeItemTypes: [ BaseItemKind.MusicAlbum ],
            recursive: true,
            fields: FIELDS,
            sortBy: [ ItemSortBy.PremiereDate, ItemSortBy.ProductionYear, ItemSortBy.SortName ],
            sortOrder: [ SortOrder.Descending ]
        })).data.Items ?? [],
        enabled: Boolean(api)
    });

    const { data: popular } = useQuery({
        queryKey: [ 'KhyloArtistTopTracks', artistId, userId ],
        queryFn: async () => popularOrder((await getLibraryApi(api!).getItems({
            userId,
            artistIds: [ artistId ],
            includeItemTypes: [ BaseItemKind.Audio ],
            recursive: true,
            fields: FIELDS,
            sortBy: [ ItemSortBy.PlayCount, ItemSortBy.SortName ],
            sortOrder: [ SortOrder.Descending ],
            limit: 40
        })).data.Items ?? []).slice(0, 10),
        enabled: Boolean(api)
    });

    const { data: similar } = useQuery({
        queryKey: [ 'KhyloArtistSimilar', artistId, userId ],
        queryFn: () => getSimilarArtistsFor(api!, userId, artist!, 12),
        enabled: Boolean(api && artist),
        staleTime: 5 * 60 * 1000
    });

    const ownAlbumIds = useMemo(() => new Set((albums ?? []).map(a => a.Id)), [ albums ]);
    const guestAlbums = useMemo(() => (appearsOn ?? []).filter(a => !ownAlbumIds.has(a.Id)), [ appearsOn, ownAlbumIds ]);

    // Their photo, or the cover of their newest album when they have none
    const firstAlbum = albums?.[0];
    const photo = artist ? musicArtUrl(api, artist, 600) : null;
    const fallbackCover = firstAlbum ? musicArtUrl(api, firstAlbum, 600) : null;
    const washSrc = (artist?.ImageTags?.Primary ? musicArtUrl(api, artist, 64) : null) ?? (firstAlbum ? musicArtUrl(api, firstAlbum, 64) : null);

    const playingThis = isPlayingFrom(player, artist);
    const playOrPause = () => {
        if (!artist) return;
        if (playingThis) musicControls.togglePlay();
        else playMusic(artist);
    };
    useStickyMusicTitle(artist?.Name, playingThis && !player.isPaused, playOrPause);

    if (!artist) {
        return <MusicPage busy><div className='mk-loading' /></MusicPage>;
    }

    const isFav = favorites.isFavorite(artist);
    const shownPopular = (popular ?? []).slice(0, showAllPopular ? 10 : 5);
    const albumCount = albums?.length ?? 0;
    const meta = [
        albumCount ? `${albumCount} ${albumCount === 1 ? 'album' : 'albums'}` : null,
        artist.Genres?.length ? artist.Genres.slice(0, 3).join(', ') : null
    ].filter(Boolean).map((part, i) => <span key={part} className={i > 0 ? 'mk-dot' : undefined}>{part}</span>);

    const albumCard = (album: BaseItemDto, subtitle: string) => {
        const playing = isPlayingFrom(player, album);
        return (
            <MusicCard
                key={album.Id}
                title={album.Name ?? ''}
                subtitle={subtitle}
                src={musicArtUrl(api, album, 400)}
                onOpen={() => go(albumPath(album.Id))}
                onPlay={() => (playing ? musicControls.togglePlay() : playMusic(album))}
                playing={playing && !player.isPaused}
                onMenu={e => openMusicMenu(e, { item: album })}
            />
        );
    };

    return (
        <MusicPage>
            <MusicHeader label='Artist' title={artist.Name ?? ''} meta={meta} cover={photo ?? fallbackCover} washSrc={washSrc} artist />

            <MusicActions>
                <MusicPlayButton
                    size={58}
                    label={`Play ${artist.Name ?? ''}`}
                    playing={playingThis && !player.isPaused}
                    buffering={playingThis && player.isBuffering}
                    onClick={playOrPause}
                />
                <MusicIconButton size={42} glyph={24} label='Shuffle' onClick={() => playMusic(artist, { shuffle: true })}>
                    <ShuffleIcon />
                </MusicIconButton>
                <MusicIconButton size={42} glyph={24} on={isFav} pressed={isFav} label={isFav ? 'Remove from favorites' : 'Add to favorites'} onClick={() => void favorites.toggle(artist)}>
                    {isFav ? <FavoriteIcon /> : <FavoriteBorderIcon />}
                </MusicIconButton>
                <MusicIconButton size={42} glyph={24} label={`More options for ${artist.Name ?? ''}`} onClick={e => openMusicMenu(e, { item: artist })}>
                    <MoreHorizIcon />
                </MusicIconButton>
                <MusicChip icon={<SensorsIcon />} disabled={radio.busy} onClick={() => void radio.start(artist)} title='Their songs, mixed with artists who really sound like them'>
                    {radio.busy ? 'Building radio…' : 'Artist radio'}
                </MusicChip>
            </MusicActions>

            {shownPopular.length > 0 && (
                <MusicSection
                    title='Popular'
                    action={(popular?.length ?? 0) > 5 ? (
                        <button type='button' className='mk-textlink' onClick={() => setShowAllPopular(v => !v)}>{showAllPopular ? 'Show fewer' : 'See more'}</button>
                    ) : undefined}
                >
                    <KmxTrackTable
                        tracks={shownPopular}
                        columns={{ art: true, album: true, plays: true }}
                        pageArtist={artist.Name}
                        from={artist.Name ?? undefined}
                        favorites={favorites}
                        onPlay={(_track, index) => playMusic(shownPopular[index], { items: shownPopular, startIndex: index }, { name: artist.Name, id: artist.Id })}
                    />
                </MusicSection>
            )}

            {albums && albums.length > 0 ? (
                <MusicShelf title='Albums'>
                    {albums.map(album => albumCard(album, [ album.ProductionYear, 'Album' ].filter(Boolean).join(' · ')))}
                </MusicShelf>
            ) : (albums && guestAlbums.length === 0 && <MusicSection title='Albums'><MusicEmpty>No albums for this artist yet.</MusicEmpty></MusicSection>)}

            {guestAlbums.length > 0 && (
                <MusicShelf title='Appears on'>
                    {guestAlbums.map(album => albumCard(album, [ album.ProductionYear, album.AlbumArtist ].filter(Boolean).join(' · ')))}
                </MusicShelf>
            )}

            {similar && similar.length > 0 && (
                <MusicShelf title='Similar artists'>
                    {similar.map(other => (
                        <MusicCard
                            key={other.Id}
                            artist
                            title={other.Name ?? ''}
                            subtitle='Artist'
                            src={musicArtUrl(api, other, 300)}
                            onOpen={() => go(artistPath(other.Id))}
                            onPlay={() => playMusic(other)}
                            playing={isPlayingFrom(player, other) && !player.isPaused}
                            onMenu={e => openMusicMenu(e, { item: other })}
                        />
                    ))}
                </MusicShelf>
            )}

            {artist.Overview && (
                <MusicSection title='About'>
                    <AboutTile name={artist.Name ?? ''} photo={photo} overview={artist.Overview} />
                </MusicSection>
            )}
        </MusicPage>
    );
};
