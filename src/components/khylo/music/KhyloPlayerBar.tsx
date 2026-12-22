import React, { useState, type FC } from 'react';
import classNames from 'classnames';

import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import FavoriteIcon from '@mui/icons-material/Favorite';
import FavoriteBorderIcon from '@mui/icons-material/FavoriteBorder';
import LyricsOutlinedIcon from '@mui/icons-material/LyricsOutlined';
import QueueMusicIcon from '@mui/icons-material/QueueMusic';
import RepeatIcon from '@mui/icons-material/Repeat';
import RepeatOneIcon from '@mui/icons-material/RepeatOne';
import ShuffleIcon from '@mui/icons-material/Shuffle';
import SkipNextIcon from '@mui/icons-material/SkipNext';
import SkipPreviousIcon from '@mui/icons-material/SkipPrevious';
import VolumeDownIcon from '@mui/icons-material/VolumeDown';
import VolumeOffIcon from '@mui/icons-material/VolumeOff';
import VolumeUpIcon from '@mui/icons-material/VolumeUp';

import { useApi } from 'hooks/useApi';
import { MusicCover, MusicIconButton, MusicPlayButton, MusicSlider, clockTime } from './MusicKit';
import { openMusicMenu } from './MusicMenu';
import { musicArtUrl } from './musicArt';
import { musicControls, useMusicPlayer } from './musicPlayer';
import { openNowPlaying, useNowPlayingOpen } from './musicUi';
import { useFavorites } from './useFavorites';
import './KhyloPlayerBar.scss';

const REPEAT_LABELS: Record<string, string> = { RepeatAll: 'Repeat all', RepeatOne: 'Repeat this song' };
export const repeatLabel = (mode: string) => REPEAT_LABELS[mode] ?? 'Repeat off';

/** The volume glyph for a level. */
export const VolumeGlyph: FC<{ volume: number; muted: boolean }> = ({ volume, muted }) => {
    if (muted || volume === 0) return <VolumeOffIcon />;
    return volume < 50 ? <VolumeDownIcon /> : <VolumeUpIcon />;
};

/**
 * The floating player bar across the content area: the song on the left, the transport and seek line in the middle,
 * the lyrics, queue and volume on the right. It steps aside while Now Playing covers the window.
 */
export const KhyloPlayerBar: FC = () => {
    const { api } = useApi();
    const player = useMusicPlayer();
    const favorites = useFavorites();
    const nowPlayingOpen = useNowPlayingOpen();
    const [ seekPreview, setSeekPreview ] = useState<number | null>(null);

    const { item } = player;
    if (!item) return null;

    const duration = player.durationTicks;
    const position = seekPreview !== null ? seekPreview * duration : player.positionTicks;
    const progress = duration > 0 ? Math.min(1, player.positionTicks / duration) : 0;
    const artists = item.ArtistItems?.length ? item.ArtistItems.map(a => a.Name).join(', ') : (item.Artists?.join(', ') || item.AlbumArtist || '');
    const fav = favorites.isFavorite(item);
    const playLabel = player.isPaused ? 'Play' : 'Pause';

    return (
        <div
            className={classNames('kpb', { 'kpb--away': nowPlayingOpen })}
            role='region'
            aria-label='Music player'
            aria-hidden={nowPlayingOpen || undefined}
            onContextMenu={e => openMusicMenu(e, { item, from: player.playingFrom ?? undefined, isPlayingNow: true })}
        >
            <div className='kpb__grid'>
                <div className='kpb__left'>
                    <button type='button' className='kpb__song' onClick={() => openNowPlaying()} aria-label={`Open Now Playing: ${item.Name ?? ''}`}>
                        <MusicCover src={musicArtUrl(api, item, 112)} name={item.Album ?? item.Name} className='kpb__cover' />
                        <span className='kpb__text'>
                            <span className='kpb__title' title={item.Name ?? ''}>{item.Name}</span>
                            <span className='kpb__artist' title={artists}>{artists}</span>
                        </span>
                    </button>
                    <MusicIconButton className='kpb__heart' size={36} glyph={18} on={fav} pressed={fav} label={fav ? 'Remove from favorites' : 'Add to favorites'} onClick={() => void favorites.toggle(item)}>
                        {fav ? <FavoriteIcon /> : <FavoriteBorderIcon />}
                    </MusicIconButton>
                </div>

                <div className='kpb__centre'>
                    <div className='kpb__transport'>
                        <MusicIconButton className='kpb__shuffle' size={36} glyph={18} on={player.shuffle} pressed={player.shuffle} label={player.shuffle ? 'Shuffle on' : 'Shuffle off'} onClick={musicControls.toggleShuffle}>
                            <ShuffleIcon />
                        </MusicIconButton>
                        <MusicIconButton size={36} glyph={22} transport label='Previous' onClick={musicControls.previous}>
                            <SkipPreviousIcon />
                        </MusicIconButton>
                        <MusicPlayButton size={38} flat label={playLabel} playing={!player.isPaused} buffering={player.isBuffering} onClick={musicControls.togglePlay} />
                        <MusicIconButton size={36} glyph={22} transport label='Next' onClick={musicControls.next}>
                            <SkipNextIcon />
                        </MusicIconButton>
                        <MusicIconButton className='kpb__repeat' size={36} glyph={18} on={player.repeat !== 'RepeatNone'} pressed={player.repeat !== 'RepeatNone'} label={repeatLabel(player.repeat)} onClick={musicControls.cycleRepeat}>
                            {player.repeat === 'RepeatOne' ? <RepeatOneIcon /> : <RepeatIcon />}
                        </MusicIconButton>
                    </div>
                    <div className='kpb__seek'>
                        <span className='kpb__time kpb__time--now'>{clockTime(position)}</span>
                        <MusicSlider
                            value={progress}
                            label='Seek'
                            valueText={`${clockTime(position)} of ${clockTime(duration)}`}
                            disabled={!player.canSeek}
                            onPreview={setSeekPreview}
                            onCommit={v => musicControls.seekTicks(v * duration)}
                        />
                        <span className='kpb__time'>{clockTime(duration)}</span>
                    </div>
                </div>

                <div className='kpb__right'>
                    <MusicIconButton size={36} glyph={18} label='Lyrics' onClick={() => openNowPlaying('lyrics')}>
                        <LyricsOutlinedIcon />
                    </MusicIconButton>
                    <MusicIconButton size={36} glyph={19} label='Up next' onClick={() => openNowPlaying('queue')}>
                        <QueueMusicIcon />
                    </MusicIconButton>
                    {player.canSetVolume && (
                        <>
                            <MusicIconButton className='kpb__mute' size={36} glyph={19} label={player.isMuted ? 'Unmute' : 'Mute'} pressed={player.isMuted} onClick={musicControls.toggleMute}>
                                <VolumeGlyph volume={player.volume} muted={player.isMuted} />
                            </MusicIconButton>
                            <MusicSlider
                                className='kpb__volume'
                                fill='white'
                                live
                                value={player.isMuted ? 0 : player.volume / 100}
                                label='Volume'
                                valueText={`${player.isMuted ? 0 : player.volume}%`}
                                onCommit={v => musicControls.setVolume(v * 100)}
                            />
                        </>
                    )}
                    <MusicIconButton size={36} glyph={22} label='Open Now Playing' onClick={() => openNowPlaying()}>
                        <ExpandLessIcon />
                    </MusicIconButton>
                </div>

                {/* Phones: play and next beside the song, with a thin seek line along the bottom edge */}
                <div className='kpb__compact'>
                    <MusicPlayButton size={38} flat label={playLabel} playing={!player.isPaused} buffering={player.isBuffering} onClick={musicControls.togglePlay} />
                    <MusicIconButton size={44} glyph={24} transport label='Next' onClick={musicControls.next}>
                        <SkipNextIcon />
                    </MusicIconButton>
                </div>
            </div>
            <span className='kpb__line' style={{ transform: `scaleX(${progress})` }} aria-hidden='true' />
        </div>
    );
};
