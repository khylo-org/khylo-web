import React, { useEffect, useMemo, useState, type FC } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import AddIcon from '@mui/icons-material/Add';
import CheckIcon from '@mui/icons-material/Check';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import FavoriteIcon from '@mui/icons-material/Favorite';
import FavoriteBorderIcon from '@mui/icons-material/FavoriteBorder';
import MoreHorizIcon from '@mui/icons-material/MoreHoriz';
import SearchIcon from '@mui/icons-material/Search';
import ShuffleIcon from '@mui/icons-material/Shuffle';

import type { BaseItemDto } from '@khylo/sdk/lib/generated-client/models/base-item-dto';
import { BaseItemKind } from '@khylo/sdk/lib/generated-client/models/base-item-kind';
import { ItemFields } from '@khylo/sdk/lib/generated-client/models/item-fields';
import { ItemSortBy } from '@khylo/sdk/lib/generated-client/models/item-sort-by';
import { getLibraryApi } from '@khylo/sdk/lib/utils/api/library-api';

import { useApi } from 'hooks/useApi';
import { KmxTrackTable } from './KmxTrackTable';
import { MusicCard, MusicShelf } from './MusicCards';
import { MusicChip, MusicCover, MusicIconButton, MusicPlayButton } from './MusicKit';
import { openMusicMenu } from './MusicMenu';
import { MusicActions, MusicEmpty, MusicHeader, MusicPage } from './MusicPage';
import { musicArtUrl, totalTime } from './musicArt';
import { useStickyMusicTitle } from './musicBarTitle';
import { albumPath, artistPath, useMusicGo } from './musicNav';
import { albumKind } from './musicRules';
import { isPlayingFrom, musicControls, playMusic, useMusicStatus } from './musicPlayer';
import { openPlaylistDialog, showMusicToast } from './musicUi';
import {
    PLAYLIST_SONGS_QUERY_KEY,
    addSongs,
    fetchPlaylistAccess,
    fetchPlaylistSongs,
    moveSong,
    playlistErrorMessage,
    refreshPlaylists,
    removeSongs
} from './playlistApi';
import { moveInList, songCountLabel } from './playlistRules';
import { useFavorites } from './useFavorites';
import './MusicPages.scss';

const SONG_FIELDS = [ ItemFields.PrimaryImageAspectRatio, ItemFields.Genres, ItemFields.DateCreated, ItemFields.ParentId ];

/** Songs found by a search, for adding to the playlist being edited. */
const AddSongsPanel: FC<{ playlistId: string; inPlaylist: Set<string> }> = ({ playlistId, inPlaylist }) => {
    const { api, user } = useApi();
    const userId = user?.Id;
    const queryClient = useQueryClient();
    const [ text, setText ] = useState('');
    const [ term, setTerm ] = useState('');
    const [ busyId, setBusyId ] = useState<string | null>(null);

    // Wait for a pause in typing before asking the server
    useEffect(() => {
        const timer = window.setTimeout(() => setTerm(text.trim()), 250);
        return () => window.clearTimeout(timer);
    }, [ text ]);

    const { data: results, isFetching } = useQuery({
        queryKey: [ 'KhyloPlaylistAddSearch', term, userId ],
        queryFn: async () => (await getLibraryApi(api!).getItems({
            userId,
            searchTerm: term,
            includeItemTypes: [ BaseItemKind.Audio ],
            recursive: true,
            fields: SONG_FIELDS,
            sortBy: [ ItemSortBy.SortName ],
            limit: 30
        })).data.Items ?? [],
        enabled: Boolean(api) && term.length > 1
    });

    const add = async (song: BaseItemDto) => {
        if (!api || !song.Id || busyId) return;
        setBusyId(song.Id);
        try {
            await addSongs(api, userId, playlistId, [ song.Id ]);
            await refreshPlaylists(queryClient, playlistId);
        } catch (error) {
            showMusicToast(playlistErrorMessage(error), 'error');
        } finally {
            setBusyId(null);
        }
    };

    return (
        <section className='mk-add' aria-label='Add songs to this playlist'>
            <h2>Find something for your playlist</h2>
            <label className='mk-add__find'>
                <SearchIcon />
                <input value={text} onChange={e => setText(e.target.value)} placeholder='Search for songs, albums or artists' aria-label='Search for songs to add' />
            </label>
            {term.length > 1 && (results ?? []).length === 0 && !isFetching && <MusicEmpty>No songs found for “{term}”.</MusicEmpty>}
            <div className='mk-add__list'>
                {(results ?? []).map(song => {
                    const added = Boolean(song.Id && inPlaylist.has(song.Id));
                    return (
                        <div className='mk-add__row' key={song.Id}>
                            <MusicCover src={musicArtUrl(api, song, 96)} name={song.Album ?? song.Name} className='mk-add__cover' />
                            <span className='mk-add__text'>
                                <span className='mk-add__name'>{song.Name}</span>
                                <span className='mk-add__sub'>{[ song.Artists?.[0], song.Album ].filter(Boolean).join(' · ')}</span>
                            </span>
                            <MusicChip
                                icon={added ? <CheckIcon /> : <AddIcon />}
                                disabled={added || busyId === song.Id}
                                onClick={() => void add(song)}
                            >
                                {added ? 'Added' : 'Add'}
                            </MusicChip>
                        </div>
                    );
                })}
            </div>
        </section>
    );
};

export interface KmxCollectionPageProps {
    /** An album or an audio playlist. */
    item: BaseItemDto;
}

/** An album or a playlist: the washed header, the big play button, its songs, and for your own playlists, editing. */
export const KmxCollectionPage: FC<KmxCollectionPageProps> = ({ item }) => {
    const { api, user } = useApi();
    const userId = user?.Id;
    const go = useMusicGo();
    const queryClient = useQueryClient();
    const favorites = useFavorites();
    const player = useMusicStatus();
    const isPlaylist = item.Type === BaseItemKind.Playlist;
    const itemId = item.Id!;
    const [ editing, setEditing ] = useState(false);
    // The "add songs" panel: opened by its button, by Edit, or because the playlist is empty; once open it stays while songs go in
    const [ adding, setAdding ] = useState(false);

    // Leaving for another playlist or album ends editing and starts at the top
    useEffect(() => {
        setEditing(false);
        setAdding(false);
        window.scrollTo({ top: 0 });
    }, [ itemId ]);

    const { data: tracks } = useQuery({
        queryKey: [ PLAYLIST_SONGS_QUERY_KEY, itemId, userId ],
        queryFn: async () => {
            if (isPlaylist) return fetchPlaylistSongs(api!, userId, itemId);
            return (await getLibraryApi(api!).getItems({
                userId,
                parentId: itemId,
                includeItemTypes: [ BaseItemKind.Audio ],
                recursive: true,
                fields: SONG_FIELDS,
                sortBy: [ ItemSortBy.ParentIndexNumber, ItemSortBy.IndexNumber, ItemSortBy.SortName ]
            })).data.Items ?? [];
        },
        enabled: Boolean(api && itemId)
    });

    const { data: access } = useQuery({
        queryKey: [ 'KhyloPlaylistAccess', itemId, userId ],
        queryFn: () => fetchPlaylistAccess(api!, userId, itemId),
        enabled: Boolean(api && isPlaylist),
        staleTime: 30 * 1000
    });
    const canEdit = isPlaylist && Boolean(access?.canEdit);
    const emptyPlaylist = isPlaylist && tracks !== undefined && tracks.length === 0;
    useEffect(() => {
        if (emptyPlaylist && canEdit) setAdding(true);
    }, [ emptyPlaylist, canEdit ]);

    const albumArtist = !isPlaylist ? (item.AlbumArtists?.[0] ?? item.ArtistItems?.[0]) : undefined;
    const { data: moreByArtist } = useQuery({
        queryKey: [ 'KhyloMoreByArtist', albumArtist?.Id, userId ],
        queryFn: async () => ((await getLibraryApi(api!).getItems({
            userId,
            albumArtistIds: [ albumArtist!.Id! ],
            includeItemTypes: [ BaseItemKind.MusicAlbum ],
            recursive: true,
            fields: [ ItemFields.PrimaryImageAspectRatio ],
            sortBy: [ ItemSortBy.PremiereDate, ItemSortBy.ProductionYear, ItemSortBy.SortName ]
        })).data.Items ?? []).filter(album => album.Id !== itemId),
        enabled: Boolean(api && albumArtist?.Id)
    });

    const list = useMemo(() => tracks ?? [], [ tracks ]);
    const inPlaylist = useMemo(() => new Set(list.map(track => track.Id).filter((id): id is string => Boolean(id))), [ list ]);
    const totalTicks = list.reduce((sum, track) => sum + (track.RunTimeTicks ?? 0), 0);
    const key = [ PLAYLIST_SONGS_QUERY_KEY, itemId, userId ];
    const from = { name: item.Name, id: itemId };

    const playingThis = isPlayingFrom(player, item);
    const play = (index = 0, shuffle = false) => {
        if (list.length === 0) return;
        playMusic(list[index], { items: list, startIndex: shuffle ? undefined : index, shuffle }, from);
    };
    const playOrPause = () => (playingThis ? musicControls.togglePlay() : play(0));

    useStickyMusicTitle(item.Name, playingThis && !player.isPaused, playOrPause);

    // Reordering: the list moves at once, then the server is told; a refusal puts it back
    const move = async (fromIndex: number, to: number) => {
        if (!api || !isPlaylist || fromIndex === to) return;
        const song = list[fromIndex];
        if (!song?.PlaylistItemId) return;
        queryClient.setQueryData(key, moveInList(list, fromIndex, to));
        try {
            await moveSong(api, itemId, song.PlaylistItemId, to);
        } catch (error) {
            showMusicToast(playlistErrorMessage(error), 'error');
        } finally {
            await queryClient.invalidateQueries({ queryKey: key });
        }
    };

    const remove = async (song: BaseItemDto, index: number) => {
        if (!api || !song.PlaylistItemId) return;
        queryClient.setQueryData(key, list.filter((_, i) => i !== index));
        try {
            await removeSongs(api, itemId, [ song.PlaylistItemId ]);
            showMusicToast(`Removed ${song.Name}`);
        } catch (error) {
            showMusicToast(playlistErrorMessage(error), 'error');
        } finally {
            await refreshPlaylists(queryClient, itemId);
        }
    };

    const meta = (
        <>
            {isPlaylist ? (
                <span className='mk-head__by'>{canEdit ? 'Made by you' : 'Playlist'}</span>
            ) : albumArtist?.Id ? (
                <button type='button' className='mk-head__artist' onClick={() => go(artistPath(albumArtist.Id))}>
                    <MusicCover src={api ? `${api.basePath}/Items/${albumArtist.Id}/Images/Primary?maxWidth=64` : null} name={albumArtist.Name} artist />
                    <span>{albumArtist.Name}</span>
                </button>
            ) : (item.AlbumArtist ? <span className='mk-head__by'>{item.AlbumArtist}</span> : null)}
            {!isPlaylist && item.ProductionYear ? <span className='mk-dot'>{item.ProductionYear}</span> : null}
            {tracks && <span className='mk-dot'>{songCountLabel(list.length)}</span>}
            {totalTicks > 0 && <span className='mk-dot'>{totalTime(totalTicks)}</span>}
        </>
    );
    const isFav = favorites.isFavorite(item);
    const kind = tracks ? albumKind(item.Name, list.length, totalTicks) : albumKind(item.Name, item.ChildCount, item.RunTimeTicks);

    return (
        <MusicPage busy={!tracks}>
            <MusicHeader
                label={isPlaylist ? 'Playlist' : kind}
                title={item.Name ?? ''}
                meta={meta}
                cover={musicArtUrl(api, item, 600)}
                washSrc={musicArtUrl(api, item, 64)}
            />

            <MusicActions>
                <MusicPlayButton
                    size={58}
                    label={`Play ${item.Name ?? ''}`}
                    playing={playingThis && !player.isPaused}
                    buffering={playingThis && player.isBuffering}
                    disabled={list.length === 0}
                    onClick={playOrPause}
                />
                <MusicIconButton size={42} glyph={24} label='Shuffle' disabled={list.length === 0} onClick={() => play(0, true)}>
                    <ShuffleIcon />
                </MusicIconButton>
                {!isPlaylist && (
                    <MusicIconButton size={42} glyph={24} on={isFav} pressed={isFav} label={isFav ? 'Remove from favorites' : 'Add to favorites'} onClick={() => void favorites.toggle(item)}>
                        {isFav ? <FavoriteIcon /> : <FavoriteBorderIcon />}
                    </MusicIconButton>
                )}
                <MusicIconButton
                    size={42}
                    glyph={24}
                    label={isPlaylist && canEdit ? 'Playlist details' : `More options for ${item.Name ?? ''}`}
                    onClick={e => (isPlaylist && canEdit ? openPlaylistDialog({ playlistId: itemId }) : openMusicMenu(e, { item, from: item.Name ?? undefined }))}
                >
                    <MoreHorizIcon />
                </MusicIconButton>
                {canEdit && !editing && (
                    <MusicChip selected={adding} icon={<AddIcon />} onClick={() => setAdding(v => emptyPlaylist || !v)}>Add songs</MusicChip>
                )}
                {canEdit && (
                    <MusicChip selected={editing} icon={editing ? <CheckIcon /> : <EditOutlinedIcon />} onClick={() => setEditing(v => !v)}>
                        {editing ? 'Done' : 'Edit'}
                    </MusicChip>
                )}
            </MusicActions>

            <div className='mk-page__list'>
                {editing && <p className='mk-hint'>Drag a song by its handle to reorder, or focus the handle and use the arrow keys. The minus button takes a song out of this playlist (it stays in your library).</p>}

                {tracks && list.length === 0 ? (
                    <MusicEmpty>
                        {isPlaylist ? (canEdit ? 'Nothing in this playlist yet. Search below to add songs.' : 'Nothing in this playlist yet.') : 'No songs found for this album.'}
                    </MusicEmpty>
                ) : (
                    <KmxTrackTable
                        tracks={list}
                        header
                        discs={!isPlaylist}
                        from={item.Name ?? undefined}
                        pageArtist={albumArtist?.Name ?? item.AlbumArtist}
                        columns={{ art: isPlaylist, album: isPlaylist, plays: !isPlaylist }}
                        favorites={favorites}
                        onPlay={(_track, index) => play(index)}
                        edit={editing && canEdit ? { onMove: (a, b) => void move(a, b), onRemove: (song, index) => void remove(song, index) } : undefined}
                        onRemoveFromPlaylist={canEdit ? (song, index) => void remove(song, index) : undefined}
                    />
                )}
            </div>

            {isPlaylist && canEdit && (editing || adding) && <AddSongsPanel playlistId={itemId} inPlaylist={inPlaylist} />}

            {!isPlaylist && albumArtist && moreByArtist && moreByArtist.length > 0 && (
                <MusicShelf title={`More by ${albumArtist.Name ?? ''}`}>
                    {moreByArtist.map(album => (
                        <MusicCard
                            key={album.Id}
                            title={album.Name ?? ''}
                            subtitle={[ album.ProductionYear, 'Album' ].filter(Boolean).join(' · ')}
                            src={musicArtUrl(api, album, 400)}
                            onOpen={() => go(albumPath(album.Id))}
                            onPlay={() => (isPlayingFrom(player, album) ? musicControls.togglePlay() : playMusic(album))}
                            playing={isPlayingFrom(player, album) && !player.isPaused}
                            onMenu={e => openMusicMenu(e, { item: album })}
                        />
                    ))}
                </MusicShelf>
            )}
        </MusicPage>
    );
};
