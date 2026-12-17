import React, { useEffect, useState, type CSSProperties, type FC } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import AddIcon from '@mui/icons-material/Add';
import CheckIcon from '@mui/icons-material/Check';
import BookmarkIcon from '@mui/icons-material/Bookmark';
import DoneAllIcon from '@mui/icons-material/DoneAll';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import type { BaseItemDto } from '@khylo/sdk/lib/generated-client/models/base-item-dto';
import { BaseItemKind } from '@khylo/sdk/lib/generated-client/models/base-item-kind';

import { useApi } from 'hooks/useApi';
import { useToggleFavoriteMutation, useTogglePlayedMutation } from 'hooks/useFetchItems';
import {
    formatTicksToDuration,
    formatTimeRemaining,
    getItemImageUrl,
    getCardLine,
    getPlaybackPercentage,
    isAudiobookMediaItem,
    isEbookMediaItem,
    playMediaItem
} from '../media/mediaUtils';
import './KhyloHoverPreview.scss';

interface PreviewState {
    item: BaseItemDto;
    rect: DOMRect;
    /** The card's own picture, already on screen: shown while the wide one arrives */
    placeholder: string | null;
}

// One preview at a time, opened by whichever card the mouse rests on
let state: PreviewState | null = null;
const listeners = new Set<(s: PreviewState | null) => void>();
let openTimer: ReturnType<typeof setTimeout> | undefined;
let closeTimer: ReturnType<typeof setTimeout> | undefined;

function publish(next: PreviewState | null) {
    state = next;
    for (const l of listeners) l(next);
}

/** A card was pointed at: its preview opens after a short rest, so moving across a row doesn't flash previews. */
export function schedulePreview(item: BaseItemDto, element: HTMLElement, placeholder: string | null, delayMs = 380): void {
    if (closeTimer) clearTimeout(closeTimer);
    if (openTimer) clearTimeout(openTimer);
    openTimer = setTimeout(() => element.isConnected && publish({ item, rect: element.getBoundingClientRect(), placeholder }), delayMs);
}

export function cancelPreviewSoon(delayMs = 180): void {
    if (openTimer) clearTimeout(openTimer);
    openTimer = undefined;
    if (closeTimer) clearTimeout(closeTimer);
    closeTimer = setTimeout(() => publish(null), delayMs);
}

export function closePreview(): void {
    if (openTimer) clearTimeout(openTimer);
    if (closeTimer) clearTimeout(closeTimer);
    if (state) publish(null);
}

const MARGIN = 16;
// The most the words and buttons under the picture can take
const BODY_HEIGHT = 210;

function getPlayLabel(item: BaseItemDto, progress: number): string {
    const resuming = progress > 0;
    if (isEbookMediaItem(item)) return resuming ? 'Resume reading' : 'Read';
    if (isAudiobookMediaItem(item)) return resuming ? 'Resume listening' : 'Listen';
    return resuming ? 'Resume' : 'Play';
}

/** Year and length (or which episode), then the score */
function getMetaLine(item: BaseItemDto, progress: number): string[] {
    const meta: string[] = [];
    if (item.Type === BaseItemKind.Episode) meta.push(getCardLine(item));
    else if (item.ProductionYear) meta.push(String(item.ProductionYear));
    if (progress > 0) {
        const left = formatTimeRemaining(item.RunTimeTicks, item.UserData?.PlaybackPositionTicks);
        if (left) meta.push(left);
    } else if (item.RunTimeTicks) {
        meta.push(formatTicksToDuration(item.RunTimeTicks));
    }
    if (item.CommunityRating) meta.push(`★ ${item.CommunityRating.toFixed(1)}`);
    return meta;
}

/** Where the preview sits: centred on the card, a little larger, kept inside the window. */
function place(rect: DOMRect) {
    const width = Math.round(Math.min(Math.max(rect.width * 1.5, 340), 400));
    const imageHeight = Math.round(width * 9 / 16);
    let left = rect.left + rect.width / 2 - width / 2;
    left = Math.max(MARGIN, Math.min(left, window.innerWidth - width - MARGIN));
    const top = Math.max(8, Math.min(rect.top - 28, window.innerHeight - imageHeight - BODY_HEIGHT - MARGIN));
    // Grows out of the card it belongs to
    const originX = rect.left + rect.width / 2 - left;
    const originY = rect.top + rect.height / 2 - top;
    const from = Math.max(0.4, Math.min(0.95, rect.width / width));
    return { width, imageHeight, left, top, from, origin: `${originX}px ${originY}px` };
}

const PreviewCard: FC<PreviewState> = ({ item, rect, placeholder }) => {
    const { api } = useApi();
    const navigate = useNavigate();
    const favorite = useToggleFavoriteMutation();
    const played = useTogglePlayedMutation();
    const [ isFavorite, setIsFavorite ] = useState(Boolean(item.UserData?.IsFavorite));
    const [ isPlayed, setIsPlayed ] = useState(Boolean(item.UserData?.Played));
    const [ logoFailed, setLogoFailed ] = useState(false);
    const [ isLoaded, setIsLoaded ] = useState(false);

    const box = place(rect);
    const isEpisode = item.Type === BaseItemKind.Episode;
    const backdrop = getItemImageUrl(api, item, 'backdrop', 800) || getItemImageUrl(api, item, 'primary', 720);
    const logo = !logoFailed ? getItemImageUrl(api, item, 'logo', 500) : null;
    const title = isEpisode && item.SeriesName ? item.SeriesName : item.Name;
    const progress = getPlaybackPercentage(item);
    const playLabel = getPlayLabel(item, progress);
    const meta = getMetaLine(item, progress);
    const genres = (item.Genres || []).slice(0, 3).join('  ·  ');

    const openDetails = () => {
        closePreview();
        if (item.Id) navigate(`/details?id=${item.Id}`);
    };

    return (
        <div
            className='khylo-hover-preview'
            style={{ left: box.left, top: box.top, width: box.width, transformOrigin: box.origin, '--khylo-from': box.from } as CSSProperties}
            onMouseEnter={() => {
                if (closeTimer) clearTimeout(closeTimer);
            }}
            onMouseLeave={() => cancelPreviewSoon()}
            role='dialog'
            aria-label={`${title ?? ''} preview`}
        >
            <button type='button' className='khylo-hover-preview__art' style={{ height: box.imageHeight }} onClick={openDetails} aria-label={`Open ${title ?? ''}`}>
                {placeholder && !isLoaded && <img src={placeholder} alt='' className='khylo-hover-preview__img khylo-hover-preview__img--waiting' />}
                {backdrop && <img src={backdrop} alt='' className='khylo-hover-preview__img' style={{ opacity: isLoaded ? 1 : 0 }} onLoad={() => setIsLoaded(true)} />}
                <span className='khylo-hover-preview__fade' />
                {logo ? (
                    <img src={logo} alt={title ?? ''} className='khylo-hover-preview__logo' onError={() => setLogoFailed(true)} />
                ) : (
                    <span className='khylo-hover-preview__title'>{title}</span>
                )}
                {progress > 0 && <span className='khylo-hover-preview__progress'><span style={{ width: `${progress}%` }} /></span>}
            </button>
            <div className='khylo-hover-preview__body'>
                <div className='khylo-hover-preview__buttons'>
                    <button
                        type='button'
                        className='khylo-hover-preview__btn khylo-hover-preview__btn--play'
                        title={playLabel}
                        aria-label={playLabel}
                        onClick={() => {
                            closePreview();
                            const resume = item.UserData?.PlaybackPositionTicks || 0;
                            playMediaItem(item, { startPositionTicks: resume > 0 ? resume : undefined });
                        }}
                    >
                        <PlayArrowIcon />
                    </button>
                    <button
                        type='button'
                        className={`khylo-hover-preview__btn${isFavorite ? ' khylo-hover-preview__btn--on' : ''}`}
                        title={isFavorite ? 'Remove from your watchlist' : 'Add to your watchlist'}
                        aria-label={isFavorite ? 'Remove from your watchlist' : 'Add to your watchlist'}
                        onClick={() => {
                            if (!item.Id) return;
                            favorite.mutate({ itemId: item.Id, isFavorite });
                            setIsFavorite(f => !f);
                        }}
                    >
                        {isFavorite ? <BookmarkIcon /> : <AddIcon />}
                    </button>
                    <button
                        type='button'
                        className={`khylo-hover-preview__btn${isPlayed ? ' khylo-hover-preview__btn--on' : ''}`}
                        title={isPlayed ? 'Mark unwatched' : 'Mark watched'}
                        aria-label={isPlayed ? 'Mark unwatched' : 'Mark watched'}
                        onClick={() => {
                            if (!item.Id) return;
                            played.mutate({ itemId: item.Id, isPlayed });
                            setIsPlayed(p => !p);
                        }}
                    >
                        {isPlayed ? <DoneAllIcon /> : <CheckIcon />}
                    </button>
                    <span className='khylo-hover-preview__spacer' />
                    <button type='button' className='khylo-hover-preview__btn' title='More about this' aria-label='More about this' onClick={openDetails}>
                        <ExpandMoreIcon />
                    </button>
                </div>
                <div className='khylo-hover-preview__meta'>
                    {item.OfficialRating && <span className='khylo-hover-preview__rating'>{item.OfficialRating}</span>}
                    {meta.map(m => <span key={m}>{m}</span>)}
                </div>
                {genres && <div className='khylo-hover-preview__genres'>{genres}</div>}
                {item.Overview && <p className='khylo-hover-preview__overview'>{item.Overview}</p>}
            </div>
        </div>
    );
};

/** Draws the open preview (one host in the app shell). Scrolling or pressing a key closes it. */
export const KhyloHoverPreviewHost: FC = () => {
    const [ current, setCurrent ] = useState<PreviewState | null>(state);

    useEffect(() => {
        listeners.add(setCurrent);
        const close = () => closePreview();
        window.addEventListener('scroll', close, { capture: true, passive: true });
        window.addEventListener('keydown', close);
        window.addEventListener('blur', close);
        return () => {
            listeners.delete(setCurrent);
            window.removeEventListener('scroll', close, { capture: true });
            window.removeEventListener('keydown', close);
            window.removeEventListener('blur', close);
        };
    }, []);

    if (!current) return null;
    return createPortal(<PreviewCard key={current.item.Id} {...current} />, document.body);
};
