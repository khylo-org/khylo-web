import React, { Fragment, useState, type CSSProperties, type FC, type MouseEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import classNames from 'classnames';

import AccessTimeIcon from '@mui/icons-material/AccessTime';
import AlbumOutlinedIcon from '@mui/icons-material/AlbumOutlined';
import DragIndicatorIcon from '@mui/icons-material/DragIndicator';
import FavoriteIcon from '@mui/icons-material/Favorite';
import FavoriteBorderIcon from '@mui/icons-material/FavoriteBorder';
import MoreHorizIcon from '@mui/icons-material/MoreHoriz';
import PauseIcon from '@mui/icons-material/Pause';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import RemoveCircleOutlineIcon from '@mui/icons-material/RemoveCircleOutline';

import type { BaseItemDto } from '@khylo/sdk/lib/generated-client/models/base-item-dto';

import { useApi } from 'hooks/useApi';
import { MusicCover, MusicEqualizer } from './MusicKit';
import { openMusicMenu } from './MusicMenu';
import { musicArtUrl, trackTime } from './musicArt';
import { closeNowPlaying } from './musicUi';
import { musicControls, useMusicStatus } from './musicPlayer';
import type { Favorites } from './useFavorites';
import './KmxTrackTable.scss';

export interface KmxTrackColumns {
    /** A 40 px cover beside the title (56 px rows). */
    art?: boolean;
    /** The artist under the title. Default on. */
    artist?: boolean;
    album?: boolean;
    /** Shows only when at least one of the songs has been played. */
    plays?: boolean;
}

export interface KmxTrackTableProps {
    tracks: BaseItemDto[];
    columns?: KmxTrackColumns;
    favorites: Favorites;
    /** Plays from this row, with the list as the queue. */
    onPlay: (track: BaseItemDto, index: number) => void;
    /** Where these songs come from (an album, a playlist), for Now Playing and the menu. */
    from?: string;
    /** Leave out the artist line when the page is about this artist and they are the only one on the song. */
    pageArtist?: string | null;
    /** Column headings (#, TITLE, ALBUM, PLAYS, a clock). */
    header?: boolean;
    /** "Disc 2" lines where each disc starts, when the album has more than one. */
    discs?: boolean;
    /** Present while a playlist is being edited: rows can be dragged and removed. */
    edit?: {
        onRemove: (track: BaseItemDto, index: number) => void;
        onMove: (from: number, to: number) => void;
    };
    /** A song inside one of your playlists: the menu offers to take it out. */
    onRemoveFromPlaylist?: (track: BaseItemDto, index: number) => void;
    /** A song to draw the eye to (arriving from a link). */
    highlightId?: string | null;
}

/** The song list: Spotify's rows in Khylo's colours. The song playing now is orange with moving bars. */
export const KmxTrackTable: FC<KmxTrackTableProps> = ({
    tracks, columns = {}, favorites, onPlay, from, pageArtist, header, discs, edit, onRemoveFromPlaylist, highlightId
}) => {
    const { api } = useApi();
    const navigate = useNavigate();
    const player = useMusicStatus();
    const [ dragFrom, setDragFrom ] = useState<number | null>(null);
    const [ dropAt, setDropAt ] = useState<number | null>(null);

    const showArt = Boolean(columns.art);
    // An empty column under a heading looks broken: only once something here has been played
    const showPlays = Boolean(columns.plays) && tracks.some(track => (track.UserData?.PlayCount ?? 0) > 0);
    const columnsFor = (narrow: boolean) => [
        edit ? '24px' : null,
        '32px',
        showArt ? '40px' : null,
        'minmax(0, 1fr)',
        columns.album && !narrow ? 'clamp(150px, 26%, 280px)' : null,
        showPlays && !narrow ? '80px' : null,
        '32px',
        '48px',
        edit ? '32px' : null,
        '32px'
    ].filter(Boolean).join(' ');
    // A narrow list (a phone, a small window) drops the album and the plays
    const style = { '--mk-cols': columnsFor(false), '--mk-cols-narrow': columnsFor(true) } as CSSProperties;

    const multiDisc = discs && new Set(tracks.map(t => t.ParentIndexNumber ?? 1)).size > 1;

    const endDrag = () => {
        setDragFrom(null);
        setDropAt(null);
    };

    // Real links (a middle click opens a new tab); a plain click stays in this tab
    const go = (path: string) => (e: MouseEvent) => {
        e.stopPropagation();
        if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey) return;
        e.preventDefault();
        closeNowPlaying();
        navigate(path);
    };

    return (
        <div className={classNames('mk-tracks', { 'mk-tracks--art': showArt })} style={style} role='table'>
            {header && (
                <div className='mk-tracks__head' role='row'>
                    {edit && <span />}
                    <span className='mk-tracks__num' role='columnheader'>#</span>
                    {showArt && <span />}
                    <span role='columnheader'>Title</span>
                    {columns.album && <span className='mk-tracks__wide' role='columnheader'>Album</span>}
                    {showPlays && <span className='mk-tracks__right mk-tracks__wide' role='columnheader'>Plays</span>}
                    <span />
                    <span className='mk-tracks__right' role='columnheader' aria-label='Length'><AccessTimeIcon /></span>
                    {edit && <span />}
                    <span />
                </div>
            )}

            {tracks.map((track, index) => {
                const id = track.Id ?? String(index);
                const isCurrent = Boolean(player.item?.Id) && track.Id === player.item?.Id;
                const favorite = favorites.isFavorite(track);
                const artistItems = (track.ArtistItems?.length ? track.ArtistItems : (track.Artists ?? []).map(name => ({ Name: name, Id: undefined })));
                const onlyPageArtist = pageArtist && artistItems.length <= 1 && (artistItems[0]?.Name ?? '') === pageArtist;
                const showArtist = columns.artist !== false && artistItems.length > 0 && !onlyPageArtist;
                const plays = track.UserData?.PlayCount ?? 0;
                const label = [ track.Name, artistItems.map(a => a.Name).join(', ') ].filter(Boolean).join(' · ');
                const disc = track.ParentIndexNumber ?? 1;
                const newDisc = multiDisc && (index === 0 || (tracks[index - 1].ParentIndexNumber ?? 1) !== disc);

                const start = () => {
                    if (isCurrent) musicControls.togglePlay();
                    else onPlay(track, index);
                };
                const menu = (e: MouseEvent) => openMusicMenu(e, {
                    item: track,
                    from,
                    play: () => onPlay(track, index),
                    onRemoveFromPlaylist: onRemoveFromPlaylist ? () => onRemoveFromPlaylist(track, index) : undefined
                });

                return (
                    <Fragment key={track.PlaylistItemId ?? id}>
                        {newDisc && (
                            <div className='mk-tracks__disc' role='row'>
                                <AlbumOutlinedIcon />
                                <span>Disc {disc}</span>
                            </div>
                        )}
                        <div
                            className={classNames('mk-row', {
                                'mk-row--current': isCurrent,
                                'mk-row--fav': favorite,
                                'mk-row--highlight': highlightId && track.Id === highlightId,
                                'mk-row--dragging': dragFrom === index,
                                'mk-row--drop-above': dragFrom !== null && dropAt === index && dragFrom > index,
                                'mk-row--drop-below': dragFrom !== null && dropAt === index && dragFrom < index
                            })}
                            role='row'
                            tabIndex={0}
                            aria-label={label}
                            data-track-id={track.Id}
                            draggable={Boolean(edit)}
                            onClick={start}
                            onContextMenu={menu}
                            onKeyDown={e => {
                                if (e.key === 'Enter' && e.target === e.currentTarget) start();
                            }}
                            onDragStart={edit ? e => {
                                setDragFrom(index);
                                e.dataTransfer.effectAllowed = 'move';
                                e.dataTransfer.setData('text/plain', String(index));
                            } : undefined}
                            onDragOver={edit ? e => {
                                if (dragFrom === null) return;
                                e.preventDefault();
                                setDropAt(index);
                            } : undefined}
                            onDrop={edit ? e => {
                                e.preventDefault();
                                if (dragFrom !== null && dragFrom !== index) edit.onMove(dragFrom, index);
                                endDrag();
                            } : undefined}
                            onDragEnd={edit ? endDrag : undefined}
                        >
                            {edit && (
                                <button
                                    type='button'
                                    className='mk-row__grip'
                                    aria-label={`Move ${track.Name}. Use the up and down arrow keys.`}
                                    onClick={e => e.stopPropagation()}
                                    onKeyDown={e => {
                                        if (e.key === 'ArrowUp' && index > 0) {
                                            e.preventDefault();
                                            edit.onMove(index, index - 1);
                                        } else if (e.key === 'ArrowDown' && index < tracks.length - 1) {
                                            e.preventDefault();
                                            edit.onMove(index, index + 1);
                                        }
                                    }}
                                >
                                    <DragIndicatorIcon />
                                </button>
                            )}

                            <span className='mk-row__num'>
                                {isCurrent ? <MusicEqualizer paused={player.isPaused} className='mk-row__eq' /> : <span className='mk-row__idx'>{discs && track.IndexNumber ? track.IndexNumber : index + 1}</span>}
                                <span className='mk-row__glyph' aria-hidden='true'>{isCurrent && !player.isPaused ? <PauseIcon /> : <PlayArrowIcon />}</span>
                            </span>

                            {showArt && <MusicCover src={musicArtUrl(api, track, 96)} name={track.Album ?? track.Name} className='mk-row__cover' />}

                            <span className='mk-row__text'>
                                <span className='mk-row__name' title={track.Name ?? ''}>{track.Name}</span>
                                {showArtist && (
                                    <span className='mk-row__artist'>
                                        {artistItems.map((artist, i) => (
                                            <Fragment key={artist.Id ?? artist.Name ?? i}>
                                                {i > 0 && ', '}
                                                {artist.Id ? (
                                                    <a href={`#/music?artistId=${artist.Id}`} className='mk-row__link' onClick={go(`/music?artistId=${artist.Id}`)} tabIndex={-1}>{artist.Name}</a>
                                                ) : artist.Name}
                                            </Fragment>
                                        ))}
                                    </span>
                                )}
                            </span>

                            {columns.album && (
                                <span className='mk-row__album'>
                                    {track.AlbumId ? (
                                        <a href={`#/details?id=${track.AlbumId}`} className='mk-row__link' onClick={go(`/details?id=${track.AlbumId}`)} tabIndex={-1}>{track.Album || 'Single'}</a>
                                    ) : (track.Album || '')}
                                </span>
                            )}

                            {showPlays && <span className='mk-row__plays'>{plays > 0 ? plays.toLocaleString() : ''}</span>}

                            <button
                                type='button'
                                className={classNames('mk-row__heart', { 'is-on': favorite })}
                                aria-label={favorite ? `Remove ${track.Name} from favorites` : `Add ${track.Name} to favorites`}
                                aria-pressed={favorite}
                                onClick={e => {
                                    e.stopPropagation();
                                    void favorites.toggle(track);
                                }}
                            >
                                {favorite ? <FavoriteIcon /> : <FavoriteBorderIcon />}
                            </button>

                            <span className='mk-row__time'>{trackTime(track.RunTimeTicks)}</span>

                            {edit && (
                                <button
                                    type='button'
                                    className='mk-row__remove'
                                    aria-label={`Remove ${track.Name} from this playlist`}
                                    title='Remove from this playlist'
                                    onClick={e => {
                                        e.stopPropagation();
                                        edit.onRemove(track, index);
                                    }}
                                >
                                    <RemoveCircleOutlineIcon />
                                </button>
                            )}

                            <button type='button' className='mk-row__more' aria-label={`More options for ${track.Name}`} onClick={menu}>
                                <MoreHorizIcon />
                            </button>
                        </div>
                    </Fragment>
                );
            })}
        </div>
    );
};
