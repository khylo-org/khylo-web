import React, { type FC, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import classNames from 'classnames';
import CloseRounded from '@mui/icons-material/CloseRounded';
import HomeRounded from '@mui/icons-material/HomeRounded';
import VolumeOffRounded from '@mui/icons-material/VolumeOffRounded';
import VolumeUpRounded from '@mui/icons-material/VolumeUpRounded';

import { useApi } from 'hooks/useApi';
import { stopMusic } from '../music/musicPlayer';
import './KhyloOriginalMenu.scss';

interface MenuButton {
    Number: number;
    X: number;
    Y: number;
    Width: number;
    Height: number;
    Up: number;
    Down: number;
    Left: number;
    Right: number;
    IsAutomatic: boolean;
    HasHighlight: boolean;
}
interface MenuPage { Seconds: number; Selected: number; Buttons: MenuButton[] }
export interface MenuPlay { Title: number; IsMain: boolean; StartSeconds: number; Audio?: number | null; Subtitle?: number | null }
interface MenuStep {
    State: string;
    Play?: MenuPlay | null;
    Cell?: string | null;
    HasVideo: boolean;
    IsWide: boolean;
    Seconds: number;
    Loops: boolean;
    HoldSeconds: number;
    NextCell?: string | null;
    Pages: MenuPage[];
}

type Action = 'Start' | 'Press' | 'Next' | 'Root';

const CONTROLS_MS = 3000;
// A picture that takes longer than this shouldn't hold up the menu
const PICTURE_WAIT_MS = 2500;

const ARROWS: Record<string, 'Up' | 'Down' | 'Left' | 'Right'> = {
    ArrowUp: 'Up',
    ArrowDown: 'Down',
    ArrowLeft: 'Left',
    ArrowRight: 'Right'
};

const loadPicture = (url: string) => new Promise<void>(resolve => {
    const image = new Image();
    image.onload = () => resolve();
    image.onerror = () => resolve();
    setTimeout(resolve, PICTURE_WAIT_MS);
    image.src = url;
});

/** Pages of buttons come and go with the video. Until it plays, the first one shows. */
const pageAt = (pages: MenuPage[], seconds: number | null) => {
    if (!pages.length) return -1;
    if (seconds === null) return 0;
    let found = -1;
    pages.forEach((p, i) => {
        if (p.Seconds <= seconds + 0.1) found = i;
    });
    return found;
};

interface KhyloOriginalMenuProps {
    itemId: string;
    title: string;
    /** Carry on from here, after something the menu played has ended. */
    resumeState?: string;
    onPlay: (play: MenuPlay, state: string) => void;
    /** The disc has no menu that works. */
    onUnavailable: () => void;
    onClose: () => void;
}

/**
 * A DVD's own menu, as on a DVD player: its video, its music and its buttons. The server works out what the disc does;
 * this shows the video, moves the highlight and tells the server which button was pressed.
 */
export const KhyloOriginalMenu: FC<KhyloOriginalMenuProps> = ({ itemId, title, resumeState, onPlay, onUnavailable, onClose }) => {
    const { api } = useApi();
    const [ step, setStep ] = useState<MenuStep | null>(null);
    // Goes up whenever a piece of video starts, even when it's the same piece again
    const [ run, setRun ] = useState(0);
    const [ time, setTime ] = useState<number | null>(null);
    const [ selected, setSelected ] = useState(1);
    const [ pressed, setPressed ] = useState(false);
    const [ muted, setMuted ] = useState(false);
    const [ showControls, setShowControls ] = useState(true);
    const rootRef = useRef<HTMLDivElement>(null);
    const videoRef = useRef<HTMLVideoElement>(null);
    const request = useRef(0);
    const shownCell = useRef<string | null>();
    const holdTimer = useRef<ReturnType<typeof setTimeout>>();
    const controlsTimer = useRef<ReturnType<typeof setTimeout>>();

    // The newest of these is always the one to call, without starting the disc again when the page behind redraws
    const callbacks = useRef({ onPlay, onUnavailable, onClose });
    callbacks.current = { onPlay, onUnavailable, onClose };

    const url = useCallback((path: string, params: Record<string, string | number | boolean>) => {
        const query = new URLSearchParams(Object.entries(params).map(([ k, v ]) => [ k, String(v) ]));
        return `${api?.basePath}/Khylo/Disc/${itemId}/Menu/${path}?${query.toString()}&ApiKey=${api?.accessToken}`;
    }, [ api, itemId ]);

    // eslint-disable-next-line sonarjs/cognitive-complexity
    const send = useCallback(async (action: Action, state?: string, page = 0, button = 0) => {
        if (!api) return;
        // Only the latest request counts: a button can be pressed just as the video ends
        const id = ++request.current;
        clearTimeout(holdTimer.current);
        try {
            const response = await axios.request<MenuStep | ''>({
                method: 'POST',
                url: `${api.basePath}/Khylo/Disc/${itemId}/Menu/${action}`,
                params: action === 'Start' ? { language: navigator.language.slice(0, 2) } : undefined,
                data: action === 'Start' ? undefined : { State: state, Page: page, Button: button },
                headers: { Authorization: `MediaBrowser Token="${api.accessToken}"` }
            });
            if (id !== request.current) return;
            const next = response.data;
            // Coming back from a film always ends at a menu, even when the disc itself would stop
            if (!next && !shownCell.current && action !== 'Start') {
                void send('Start');
                return;
            }
            if (!next) {
                callbacks.current.onClose();
                return;
            }
            if (next.Play) {
                callbacks.current.onPlay(next.Play, next.State);
                return;
            }
            // Keep showing what's there until the new picture is ready, so nothing flashes black
            await loadPicture(url('Video', { cell: next.Cell || '', still: true }));
            if (id !== request.current) return;
            setStep(next);
            setPressed(false);
            // A choice that stays on the same menu doesn't interrupt its video
            if (action === 'Press' && next.Cell === shownCell.current && videoRef.current?.ended === false) return;
            shownCell.current = next.Cell;
            setRun(n => n + 1);
            setTime(null);
            setSelected(next.Pages[0]?.Selected || 1);
        } catch {
            if (id !== request.current) return;
            setPressed(false);
            if (shownCell.current) return;
            if (action === 'Start') callbacks.current.onUnavailable();
            else void send('Start');
        }
    }, [ api, itemId, url ]);

    // Music and video never play together
    useEffect(() => {
        stopMusic();
    }, []);

    useEffect(() => {
        void send(resumeState ? 'Next' : 'Start', resumeState);
        return () => {
            // eslint-disable-next-line react-hooks/exhaustive-deps -- a counter, so its newest value is the right one
            request.current++;
            clearTimeout(holdTimer.current);
        };
    }, [ send, resumeState ]);

    const wakeControls = useCallback(() => {
        setShowControls(true);
        clearTimeout(controlsTimer.current);
        controlsTimer.current = setTimeout(() => setShowControls(false), CONTROLS_MS);
    }, []);

    useEffect(() => {
        rootRef.current?.focus();
        wakeControls();
        // The page behind keeps still, and its scroll bar goes
        const page = document.documentElement;
        const overflow = page.style.overflow;
        page.style.overflow = 'hidden';
        return () => {
            clearTimeout(controlsTimer.current);
            page.style.overflow = overflow;
        };
    }, [wakeControls]);

    const pageIndex = pageAt(step?.Pages ?? [], time);
    const page = step?.Pages[pageIndex];
    const buttons = useMemo(() => page?.Buttons ?? [], [page]);

    // A page can choose the button to start on
    useEffect(() => {
        if (page?.Selected) setSelected(page.Selected);
    }, [page]);

    const current = buttons.find(b => b.Number === selected) ?? buttons[0];
    const hasHighlights = buttons.some(b => b.HasHighlight);

    const goOn = useCallback(() => {
        if (step) void send('Next', step.State);
    }, [ send, step ]);

    // The last picture is held for as long as the disc says
    const onEnded = useCallback(() => {
        clearTimeout(holdTimer.current);
        if (!step || step.Loops || step.HoldSeconds < 0) return;
        holdTimer.current = setTimeout(goOn, step.HoldSeconds * 1000);
    }, [ goOn, step ]);

    // Without video, the picture stays and the disc's own timing is kept with a timer
    const waitWithoutVideo = useCallback(() => {
        clearTimeout(holdTimer.current);
        if (!step || step.Loops || step.HoldSeconds < 0) return;
        holdTimer.current = setTimeout(goOn, (step.Seconds + step.HoldSeconds) * 1000);
    }, [ goOn, step ]);

    useEffect(() => {
        if (step && !step.HasVideo) waitWithoutVideo();
    }, [ step, waitWithoutVideo ]);

    const press = useCallback((button?: MenuButton) => {
        if (!step) return;
        // During an animation there may be nothing to press, or one hidden button that does nothing: skip ahead
        if (!button || (!hasHighlights && !step.Loops && step.HoldSeconds >= 0)) {
            if (!step.Loops && step.HoldSeconds >= 0) goOn();
            return;
        }
        setSelected(button.Number);
        setPressed(true);
        void send('Press', step.State, pageIndex, button.Number);
    }, [ step, hasHighlights, goOn, send, pageIndex ]);

    const move = useCallback((direction: 'Up' | 'Down' | 'Left' | 'Right') => {
        const target = buttons.find(b => b.Number === current?.[direction]);
        if (!target || target === current) return;
        if (target.IsAutomatic) press(target);
        else setSelected(target.Number);
    }, [ buttons, current, press ]);

    const openMain = useCallback(() => {
        if (step) void send('Root', step.State);
    }, [ send, step ]);

    const toggleMuted = useCallback(() => setMuted(m => !m), []);

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.ctrlKey || e.altKey || e.metaKey) return;
            // Enter on one of the round buttons at the top is for that button
            const onControl = e.target instanceof HTMLElement && Boolean(e.target.closest('.khylo-original__controls'));
            const isPress = e.key === 'Enter' || e.key === ' ';
            if (ARROWS[e.key]) move(ARROWS[e.key]);
            else if (isPress && !onControl) press(current);
            else if (e.key === 'Escape') onClose();
            else if (e.key === 'Backspace' || e.key.toLowerCase() === 'm') openMain();
            else return;
            e.preventDefault();
            e.stopPropagation();
        };
        window.addEventListener('keydown', onKey, true);
        return () => window.removeEventListener('keydown', onKey, true);
    }, [ move, press, current, onClose, openMain ]);

    const onPlaying = useCallback(() => {
        setTime(videoRef.current?.currentTime ?? 0);
        // Have the next piece ready, so it follows without a wait
        if (step?.NextCell) {
            void fetch(url('Video', { cell: step.NextCell })).catch(() => { /* It loads when it's needed */ });
        }
    }, [ step, url ]);

    const onTimeUpdate = useCallback(() => setTime(videoRef.current?.currentTime ?? 0), []);

    const onVideoError = useCallback(() => {
        setTime(null);
        waitWithoutVideo();
    }, [waitWithoutVideo]);

    const cell = step?.Cell;

    useEffect(() => {
        const video = videoRef.current;
        if (!video) return;
        // A browser can refuse to start with sound
        video.play().catch(() => {
            if (video.muted) return;
            video.muted = true;
            setMuted(true);
            video.play().catch(() => { /* The picture stays */ });
        });
    }, [run]);

    return (
        <div
            ref={rootRef}
            className={classNames('khylo-original', { 'khylo-original--idle': !showControls })}
            role='dialog'
            aria-label={`${title} DVD menu`}
            tabIndex={-1}
            onMouseMove={wakeControls}
            onTouchStart={wakeControls}
        >
            {!step && <p className='khylo-original__message'>Reading the disc…</p>}
            {step && cell && (
                <div className={classNames('khylo-original__stage', { 'khylo-original__stage--wide': step.IsWide })}>
                    <img className='khylo-original__layer' src={url('Video', { cell, still: true })} alt='' />
                    {step.HasVideo && (
                        // eslint-disable-next-line jsx-a11y/media-has-caption -- a menu has no captions
                        <video
                            key={run}
                            ref={videoRef}
                            className={classNames('khylo-original__layer', { 'khylo-original__layer--hidden': time === null })}
                            src={url('Video', { cell })}
                            loop={step.Loops}
                            muted={muted}
                            playsInline
                            onPlaying={onPlaying}
                            onTimeUpdate={onTimeUpdate}
                            onEnded={onEnded}
                            onError={onVideoError}
                        />
                    )}
                    {/* One picture per button, all loaded, so the highlight moves at once */}
                    {buttons.map(b => (
                        <img
                            key={`${cell}/${pageIndex}/${b.Number}`}
                            className={classNames('khylo-original__layer', { 'khylo-original__layer--hidden': b !== current })}
                            src={url('Overlay', { cell, page: pageIndex, button: b.Number })}
                            alt=''
                        />
                    ))}
                    {pressed && current && (
                        <img className='khylo-original__layer' src={url('Overlay', { cell, page: pageIndex, button: current.Number, pressed: true })} alt='' />
                    )}
                    {buttons.map(b => (
                        <button
                            key={b.Number}
                            type='button'
                            tabIndex={-1}
                            aria-label={`Menu choice ${b.Number}`}
                            className={classNames('khylo-original__button', {
                                'khylo-original__button--outlined': b === current && buttons.length > 1 && !hasHighlights
                            })}
                            style={{ left: `${b.X * 100}%`, top: `${b.Y * 100}%`, width: `${b.Width * 100}%`, height: `${b.Height * 100}%` }}
                            onMouseEnter={() => setSelected(b.Number)}
                            onClick={() => press(b)}
                        />
                    ))}
                </div>
            )}
            <div className='khylo-original__controls'>
                <button type='button' onClick={openMain} title='Main menu' aria-label='Main menu'><HomeRounded /></button>
                <button type='button' onClick={toggleMuted} title={muted ? 'Sound on' : 'Sound off'} aria-label={muted ? 'Sound on' : 'Sound off'}>
                    {muted ? <VolumeOffRounded /> : <VolumeUpRounded />}
                </button>
                <button type='button' onClick={onClose} title='Close' aria-label='Close'><CloseRounded /></button>
            </div>
        </div>
    );
};

export default KhyloOriginalMenu;
