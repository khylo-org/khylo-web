import React, { useCallback, useEffect, useRef, useState, type CSSProperties, type FC, type MouseEvent, type ReactNode } from 'react';
import classNames from 'classnames';

import AddIcon from '@mui/icons-material/Add';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import ShuffleIcon from '@mui/icons-material/Shuffle';

import { MusicChip, MusicCover, MusicPlayButton, MusicWash, hueOf } from './MusicKit';
import './MusicCards.scss';

/** A shelf: a bold title, "Show all" when it belongs to a tab, and a row of cards that scrolls sideways. */
export const MusicShelf: FC<{ title: string; onShowAll?: () => void; children: ReactNode; label?: string }> = ({ title, onShowAll, children, label }) => {
    const ref = useRef<HTMLDivElement>(null);
    const [ canBack, setCanBack ] = useState(false);
    const [ canForward, setCanForward ] = useState(false);

    const measure = useCallback(() => {
        const el = ref.current;
        if (!el) return;
        setCanBack(el.scrollLeft > 4);
        setCanForward(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
    }, []);

    useEffect(() => {
        const el = ref.current;
        if (!el) return undefined;
        const observer = new ResizeObserver(measure);
        observer.observe(el);
        return () => observer.disconnect();
    }, [ measure ]);
    useEffect(measure, [ measure, children ]);

    const scroll = (direction: 1 | -1) => ref.current?.scrollBy({ left: direction * ref.current.clientWidth * 0.8, behavior: 'smooth' });

    return (
        <section className='mk-shelf'>
            <div className='mk-shelf__head'>
                <h2>{title}</h2>
                {onShowAll && canForward && <button type='button' className='mk-shelf__all' onClick={onShowAll}>Show all</button>}
            </div>
            <div className='mk-shelf__rail'>
                <div className='mk-shelf__track' ref={ref} onScroll={measure} role='list' aria-label={label ?? title}>{children}</div>
                {canBack && <button type='button' className='mk-shelf__arrow mk-shelf__arrow--back' onClick={() => scroll(-1)} aria-label='Scroll back'><ChevronLeftIcon /></button>}
                {canForward && <button type='button' className='mk-shelf__arrow mk-shelf__arrow--forward' onClick={() => scroll(1)} aria-label='Scroll forward'><ChevronRightIcon /></button>}
            </div>
        </section>
    );
};

export interface MusicCardProps {
    title: string;
    subtitle?: string;
    src?: string | null;
    /** Round photo, centred play button (an artist). */
    artist?: boolean;
    onOpen: () => void;
    onPlay?: () => void;
    /** Its album / playlist / artist is what is playing: the play button shows pause. */
    playing?: boolean;
    buffering?: boolean;
    onMenu?: (e: MouseEvent) => void;
}

/** A card: a soft tile that lightens on hover, the cover with a shadow, a bold name, a grey line, and a play button that slides up. */
export const MusicCard: FC<MusicCardProps> = ({ title, subtitle, src, artist, onOpen, onPlay, playing, buffering, onMenu }) => (
    <div className={classNames('mk-card', { 'mk-card--artist': artist, 'mk-card--playing': playing })} role='listitem' onContextMenu={onMenu}>
        <div className='mk-card__art'>
            <MusicCover src={src} name={title} artist={artist} />
            {onPlay && (
                <MusicPlayButton size={46} className='mk-card__play' label={`Play ${title}`} playing={playing} buffering={playing && buffering} onClick={onPlay} />
            )}
        </div>
        {/* A real button stretched over the card, so it works with a keyboard and a screen reader */}
        <button type='button' className='mk-card__open' title={title} onClick={onOpen}>{title}</button>
        <div className='mk-card__sub'>{subtitle || ' '}</div>
    </div>
);

/** The first card of the Playlists tab. */
export const NewPlaylistCard: FC<{ onClick: () => void }> = ({ onClick }) => (
    <div className='mk-card mk-card--new' role='listitem'>
        <div className='mk-card__art'>
            <span className='mk-card__plus'><AddIcon /></span>
        </div>
        <button type='button' className='mk-card__open' onClick={onClick}>New playlist</button>
        <div className='mk-card__sub'>Start one with a song</div>
    </div>
);

/** Listen Now's quick tile: the cover flush left, a bold name, and a white play button that fades in on hover. */
export const QuickTile: FC<{
    title: string;
    src?: string | null;
    onOpen: () => void;
    onPlay: () => void;
    onHover?: () => void;
    playing?: boolean;
    onMenu?: (e: MouseEvent) => void;
}> = ({ title, src, onOpen, onPlay, onHover, playing, onMenu }) => (
    <div className={classNames('mk-quick', { 'mk-quick--playing': playing })} onMouseEnter={onHover} onFocus={onHover} onContextMenu={onMenu}>
        <MusicCover src={src} name={title} className='mk-quick__cover' eager />
        <button type='button' className='mk-quick__open' onClick={onOpen} title={title}>{title}</button>
        <MusicPlayButton size={40} className='mk-quick__play' label={`Play ${title}`} playing={playing} onClick={onPlay} />
    </div>
);

/** The featured artist banner on Listen Now, washed with their colours. */
export const FeaturedBanner: FC<{
    name: string;
    genres?: string;
    photo?: string | null;
    washSrc?: string | null;
    onPlay: () => void;
    onShuffle: () => void;
    onView: () => void;
    playing?: boolean;
}> = ({ name, genres, photo, washSrc, onPlay, onShuffle, onView, playing }) => (
    <section className='mk-banner' aria-label={`Featured artist: ${name}`}>
        <MusicWash variant='banner' src={washSrc} name={name} />
        <div className='mk-banner__text'>
            <div className='mk-banner__label'>Featured artist</div>
            <h2 className='mk-banner__name' title={name}>{name}</h2>
            {genres && <div className='mk-banner__genres'>{genres}</div>}
            <div className='mk-banner__actions'>
                <MusicChip main icon={<PlayArrowIcon />} onClick={onPlay} title={playing ? 'Playing now' : undefined}>Play</MusicChip>
                <MusicChip icon={<ShuffleIcon />} onClick={onShuffle}>Shuffle</MusicChip>
                <MusicChip onClick={onView}>View artist</MusicChip>
            </div>
        </div>
        <MusicCover src={photo} name={name} artist className='mk-banner__photo' />
    </section>
);

/** A genre: a colour tile from its name, the name in black weight, a count, and a tilted cover. */
export const GenreTile: FC<{ name: string; count?: string; src?: string | null; onOpen: () => void; onMenu?: (e: MouseEvent) => void }> = ({ name, count, src, onOpen, onMenu }) => (
    <button
        type='button'
        className='mk-genre'
        style={{ '--mk-hue': hueOf(name) } as CSSProperties}
        onClick={onOpen}
        onContextMenu={onMenu}
    >
        <span className='mk-genre__name'>{name}</span>
        {count && <span className='mk-genre__count'>{count}</span>}
        {src && <MusicCover src={src} name={name} className='mk-genre__cover' />}
    </button>
);

/** A decade ("1990s"): a text tile in the same colour language. */
export const DecadeTile: FC<{ name: string; onOpen: () => void; onMenu?: (e: MouseEvent) => void }> = ({ name, onOpen, onMenu }) => (
    <button type='button' className='mk-genre mk-genre--decade' style={{ '--mk-hue': hueOf(name) } as CSSProperties} onClick={onOpen} onContextMenu={onMenu}>
        <span className='mk-genre__name'>{name}</span>
    </button>
);
