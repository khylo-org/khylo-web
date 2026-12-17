import React, { useEffect, useRef, useState, type CSSProperties, type FC, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from 'react';
import classNames from 'classnames';

import MusicNoteIcon from '@mui/icons-material/MusicNote';
import PauseIcon from '@mui/icons-material/Pause';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';

import './MusicKit.scss';

/**
 * The building blocks every music screen is made of (Internal/MUSIC_DESIGN.md): the round white play button, bare icon
 * buttons, pill chips, covers that are never a hole, the cover-colour wash, the equalizer bars and the sliders.
 */

/** A hue for a name: the same name always gives the same colour (album, artist, genre or decade without a picture). */
export function hueOf(name?: string | null): number {
    let h = 0;
    const text = name ?? '';
    for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) % 360;
    return h;
}

/** The two letters shown for an artist without a photo. */
export function initialsOf(name?: string | null): string {
    // Letters and digits only (any alphabet): punctuation and symbols are not initials
    const words = (name ?? '').split(/\s+/).map(w => Array.from(w).filter(c => c.toLowerCase() !== c.toUpperCase() || /\d/.test(c)).join('')).filter(Boolean);
    if (words.length === 0) return '';
    if (words.length === 1) return Array.from(words[0]).slice(0, 2).join('').toUpperCase();
    return (Array.from(words[0])[0] + Array.from(words[1])[0]).toUpperCase();
}

// ---------------------------------------------------------------------------------------------------------------------

export type PlayButtonSize = 38 | 40 | 46 | 58 | 66;

/** The round white play button. A pause glyph while its own album / playlist / song is playing, a spinner while it waits. */
export const MusicPlayButton: FC<{
    size: PlayButtonSize;
    playing?: boolean;
    buffering?: boolean;
    label: string;
    onClick: (e: MouseEvent<HTMLButtonElement>) => void;
    flat?: boolean;
    disabled?: boolean;
    className?: string;
    tabIndex?: number;
}> = ({ size, playing, buffering, label, onClick, flat, disabled, className, tabIndex }) => (
    <button
        type='button'
        className={classNames('mk-play', { 'mk-play--flat': flat, 'mk-play--playing': playing }, className)}
        style={{ '--mk-size': `${size}px` } as CSSProperties}
        aria-label={playing ? label.replace(/^Play\b/, 'Pause') : label}
        title={playing ? label.replace(/^Play\b/, 'Pause') : label}
        onClick={e => {
            e.stopPropagation();
            onClick(e);
        }}
        disabled={disabled}
        tabIndex={tabIndex}
    >
        {buffering ? <span className='mk-play__spin' aria-hidden='true' /> : (playing ? <PauseIcon /> : <PlayArrowIcon className='mk-play__tri' />)}
    </button>
);

/** A bare icon: grey, white on hover, orange while on (favourite, shuffle, repeat). */
export const MusicIconButton: FC<{
    label: string;
    onClick: (e: MouseEvent<HTMLButtonElement>) => void;
    children: ReactNode;
    size?: 32 | 36 | 42 | 44 | 48;
    glyph?: number;
    on?: boolean;
    pressed?: boolean;
    disabled?: boolean;
    transport?: boolean;
    className?: string;
}> = ({ label, onClick, children, size = 36, glyph, on, pressed, disabled, transport, className }) => (
    <button
        type='button'
        className={classNames('mk-icon', { 'mk-icon--on': on, 'mk-icon--transport': transport }, className)}
        style={{ '--mk-size': `${size}px`, '--mk-glyph': `${glyph ?? Math.round(size * (size >= 42 ? 0.52 : 0.46))}px` } as CSSProperties}
        aria-label={label}
        title={label}
        aria-pressed={pressed}
        disabled={disabled}
        onClick={e => {
            e.stopPropagation();
            onClick(e);
        }}
    >
        {children}
    </button>
);

/** A pill: quiet by default, white when chosen or when it is the main action. */
export const MusicChip: FC<{
    children: ReactNode;
    onClick?: (e: MouseEvent<HTMLButtonElement>) => void;
    selected?: boolean;
    main?: boolean;
    icon?: ReactNode;
    role?: string;
    disabled?: boolean;
    title?: string;
    className?: string;
}> = ({ children, onClick, selected, main, icon, role, disabled, title, className }) => (
    <button
        type='button'
        className={classNames('mk-chip', { 'mk-chip--on': selected || main }, className)}
        onClick={onClick}
        role={role}
        aria-selected={role === 'tab' ? Boolean(selected) : undefined}
        aria-pressed={role === 'tab' || selected === undefined ? undefined : selected}
        disabled={disabled}
        title={title}
    >
        {icon}
        <span>{children}</span>
    </button>
);

/** The three moving bars beside the song playing now. Still when paused. */
export const MusicEqualizer: FC<{ paused?: boolean; className?: string }> = ({ paused, className }) => (
    <span className={classNames('mk-eq', { 'mk-eq--paused': paused }, className)} aria-hidden='true'>
        <i /><i /><i />
    </span>
);

// ---------------------------------------------------------------------------------------------------------------------

/**
 * A cover or a photo, always whole. With no picture (or one that fails) a colour tile from the name, with a note for an
 * album or the first letters for an artist: never a hole, never a broken-image icon.
 */
export const MusicCover: FC<{
    src?: string | null;
    name?: string | null;
    artist?: boolean;
    round?: boolean;
    className?: string;
    eager?: boolean;
}> = ({ src, name, artist, round, className, eager }) => {
    const [ loaded, setLoaded ] = useState(false);
    const [ failed, setFailed ] = useState(false);

    // A new picture starts over
    useEffect(() => {
        setLoaded(false);
        setFailed(false);
    }, [ src ]);

    const hue = hueOf(name);
    const showImage = Boolean(src) && !failed;
    return (
        <span
            className={classNames('mk-cover', { 'mk-cover--round': round || artist, 'mk-cover--empty': !showImage }, className)}
            style={{ '--mk-hue': hue } as CSSProperties}
        >
            {!showImage && (
                <span className='mk-cover__none' aria-hidden='true'>
                    {artist ? <span className='mk-cover__initials'>{initialsOf(name)}</span> : <MusicNoteIcon className='mk-cover__note' />}
                </span>
            )}
            {showImage && (
                <img
                    src={src!}
                    alt=''
                    loading={eager ? 'eager' : 'lazy'}
                    decoding='async'
                    draggable={false}
                    className={classNames({ 'is-loaded': loaded })}
                    onLoad={() => setLoaded(true)}
                    onError={() => setFailed(true)}
                />
            )}
        </span>
    );
};

// ---------------------------------------------------------------------------------------------------------------------

export type WashVariant = 'header' | 'listen' | 'banner' | 'now';

interface WashLayer {
    key: number;
    src: string | null;
    hue: number;
}

/**
 * The cover-colour wash behind a page header, the Listen Now page, the featured banner and Now Playing: a tiny copy of
 * the cover, blurred hard and made richer, eased into the page's near-black so text always sits on dark. A new cover
 * cross-fades over the old one. No picture is ever drawn here, only a glow.
 */
export const MusicWash: FC<{ src?: string | null; name?: string | null; hue?: number; variant: WashVariant; className?: string }> = ({ src, name, hue, variant, className }) => {
    const nextKey = useRef(1);
    const wanted = hue ?? hueOf(name);
    const [ layers, setLayers ] = useState<[WashLayer | null, WashLayer | null]>([ { key: 0, src: src ?? null, hue: wanted }, null ]);
    const [ front, setFront ] = useState<0 | 1>(0);

    useEffect(() => {
        const shown = layers[front];
        if (shown && shown.src === (src ?? null) && shown.hue === wanted) return undefined;
        const back: 0 | 1 = front === 0 ? 1 : 0;
        const layer: WashLayer = { key: nextKey.current++, src: src ?? null, hue: wanted };
        let cancelled = false;
        const swap = () => {
            if (cancelled) return;
            setLayers(prev => {
                const next: [WashLayer | null, WashLayer | null] = [ prev[0], prev[1] ];
                next[back] = layer;
                return next;
            });
            // Next frame, so the new layer is in place (hidden) before it fades in
            requestAnimationFrame(() => {
                if (!cancelled) setFront(back);
            });
        };
        if (layer.src) {
            // Only fade once the tiny picture is here, so the wash never flashes to nothing
            const image = new Image();
            image.onload = swap;
            image.onerror = () => {
                layer.src = null;
                swap();
            };
            image.src = layer.src;
        } else {
            swap();
        }
        return () => {
            cancelled = true;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [ src, wanted ]);

    return (
        <div className={classNames('mk-wash', `mk-wash--${variant}`, className)} aria-hidden='true'>
            {layers.map((layer, index) => layer && (
                <div
                    key={layer.key}
                    className={classNames('mk-wash__layer', { 'is-front': index === front, 'mk-wash__layer--flat': !layer.src })}
                    style={{ '--mk-hue': layer.hue } as CSSProperties}
                >
                    {layer.src && <img src={layer.src} alt='' draggable={false} />}
                </div>
            ))}
            <div className='mk-wash__scrim' />
        </div>
    );
};

// ---------------------------------------------------------------------------------------------------------------------

/**
 * A line to drag: the seek line (orange fill) or a volume (white fill). The knob shows on hover or while dragging; the
 * new value is applied when the mouse is let go (while dragging, `onPreview` sees it).
 */
export const MusicSlider: FC<{
    value: number;
    onCommit: (value: number) => void;
    onPreview?: (value: number | null) => void;
    label: string;
    valueText?: string;
    fill?: 'orange' | 'white';
    disabled?: boolean;
    live?: boolean;
    className?: string;
}> = ({ value, onCommit, onPreview, label, valueText, fill = 'orange', disabled, live, className }) => {
    const ref = useRef<HTMLDivElement>(null);
    const [ dragValue, setDragValue ] = useState<number | null>(null);
    const shown = Math.max(0, Math.min(1, dragValue ?? value));

    const at = (clientX: number) => {
        const rect = ref.current?.getBoundingClientRect();
        if (!rect || rect.width === 0) return 0;
        return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    };

    const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
        if (disabled || e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();
        e.currentTarget.setPointerCapture(e.pointerId);
        e.currentTarget.focus();
        const v = at(e.clientX);
        setDragValue(v);
        onPreview?.(v);
        if (live) onCommit(v);
    };
    const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
        if (dragValue === null) return;
        const v = at(e.clientX);
        setDragValue(v);
        onPreview?.(v);
        if (live) onCommit(v);
    };
    const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
        if (dragValue === null) return;
        const v = at(e.clientX);
        setDragValue(null);
        onPreview?.(null);
        onCommit(v);
    };
    const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
        if (disabled) return;
        const step = e.shiftKey ? 0.1 : 0.05;
        let next: number | null = null;
        if (e.key === 'ArrowRight' || e.key === 'ArrowUp') next = Math.min(1, value + step);
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') next = Math.max(0, value - step);
        else if (e.key === 'Home') next = 0;
        else if (e.key === 'End') next = 1;
        if (next !== null) {
            e.preventDefault();
            e.stopPropagation();
            onCommit(next);
        }
    };

    return (
        <div
            ref={ref}
            className={classNames('mk-slider', `mk-slider--${fill}`, { 'is-dragging': dragValue !== null, 'is-disabled': disabled }, className)}
            role='slider'
            tabIndex={disabled ? -1 : 0}
            aria-label={label}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(shown * 100)}
            aria-valuetext={valueText}
            aria-disabled={disabled}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={() => {
                setDragValue(null);
                onPreview?.(null);
            }}
            onClick={e => e.stopPropagation()}
            onKeyDown={onKeyDown}
            style={{ '--mk-value': shown } as CSSProperties}
        >
            <span className='mk-slider__line'>
                <span className='mk-slider__fill' />
            </span>
            <span className='mk-slider__knob' />
        </div>
    );
};

/** "3:08" for ticks; "--:--" when unknown. */
export function clockTime(ticks?: number | null): string {
    if (!ticks || ticks < 0 || !Number.isFinite(ticks)) return '0:00';
    const total = Math.floor(ticks / 10000000);
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const seconds = total % 60;
    const ss = String(seconds).padStart(2, '0');
    return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${ss}` : `${minutes}:${ss}`;
}
