import React, { useEffect, useLayoutEffect, useRef, useState, type FC } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import type { BaseItemDto } from '@khylo/sdk/lib/generated-client/models/base-item-dto';
import { BaseItemKind } from '@khylo/sdk/lib/generated-client/models/base-item-kind';

import { useApi } from 'hooks/useApi';
import { useToggleFavoriteMutation, useTogglePlayedMutation } from 'hooks/useFetchItems';
import { getPlaybackPercentage, isAudiobookMediaItem, isEbookMediaItem, playMediaItem } from '../media/mediaUtils';
import { openMetadataEditor } from '../metadata/metadataApi';
import { closePreview } from './KhyloHoverPreview';
import './KhyloCardMenu.scss';

interface MenuState {
    item: BaseItemDto;
    x: number;
    y: number;
    /** Offered on Continue watching cards: takes the card off the row */
    onRemoveFromContinue?: () => void;
}

let state: MenuState | null = null;
const listeners = new Set<(s: MenuState | null) => void>();
function publish(next: MenuState | null) {
    state = next;
    for (const l of listeners) l(next);
}

/** Opens the right-click menu for a card at the mouse. */
export function openCardMenu(next: MenuState): void {
    closePreview();
    publish(next);
}

export function closeCardMenu(): void {
    publish(null);
}

function menuLabels(isBook: boolean, isAudioBook: boolean) {
    if (isBook) return { resume: 'Resume reading', play: 'Read', remove: 'Remove from Continue reading', done: 'as read', undone: 'as not read' };
    if (isAudioBook) return { resume: 'Resume listening', play: 'Listen', remove: 'Remove from Continue listening', done: 'as finished', undone: 'as not finished' };
    return { resume: 'Resume', play: 'Play', remove: 'Remove from Continue watching', done: 'watched', undone: 'unwatched' };
}

const CardMenu: FC<MenuState> = ({ item, x, y, onRemoveFromContinue }) => {
    const { user } = useApi();
    const navigate = useNavigate();
    const favorite = useToggleFavoriteMutation();
    const played = useTogglePlayedMutation();
    const ref = useRef<HTMLDivElement>(null);
    const [ pos, setPos ] = useState({ left: x, top: y });

    // Kept inside the window, like any menu
    useLayoutEffect(() => {
        const el = ref.current;
        if (!el) return;
        const { width, height } = el.getBoundingClientRect();
        setPos({
            left: Math.min(x, window.innerWidth - width - 8),
            top: Math.min(y, window.innerHeight - height - 8)
        });
    }, [ x, y ]);

    const progress = getPlaybackPercentage(item);
    const isEpisode = item.Type === BaseItemKind.Episode;
    const isBook = isEbookMediaItem(item);
    const isAudioBook = isAudiobookMediaItem(item);
    const isMusic = item.Type === BaseItemKind.MusicAlbum || item.Type === BaseItemKind.Audio || item.Type === BaseItemKind.MusicArtist;
    const isFavorite = Boolean(item.UserData?.IsFavorite);
    const isPlayed = Boolean(item.UserData?.Played);
    const labels = menuLabels(isBook, isAudioBook);
    const run = (action: () => void) => () => {
        closeCardMenu();
        action();
    };

    return (
        <div ref={ref} className='khylo-card-menu' style={pos} role='menu' aria-label={`${item.Name ?? ''} options`}>
            {progress > 0 ? (
                <>
                    <button type='button' role='menuitem' className='khylo-card-menu__item' onClick={run(() => playMediaItem(item, { startPositionTicks: item.UserData?.PlaybackPositionTicks || undefined }))}>
                        {labels.resume}
                    </button>
                    <button type='button' role='menuitem' className='khylo-card-menu__item' onClick={run(() => playMediaItem(item, { startPositionTicks: 0 }))}>
                        Play from the start
                    </button>
                </>
            ) : (
                <button type='button' role='menuitem' className='khylo-card-menu__item' onClick={run(() => playMediaItem(item, {}))}>
                    {labels.play}
                </button>
            )}
            {isEpisode && item.SeriesId && (
                <button type='button' role='menuitem' className='khylo-card-menu__item' onClick={run(() => navigate(`/details?id=${item.SeriesId}`))}>
                    {`Go to ${item.SeriesName ?? 'the show'}`}
                </button>
            )}
            <button type='button' role='menuitem' className='khylo-card-menu__item' onClick={run(() => item.Id && navigate(`/details?id=${item.Id}`))}>
                Details
            </button>
            <div className='khylo-card-menu__divider' />
            {!isMusic && (
                <button type='button' role='menuitem' className='khylo-card-menu__item' onClick={run(() => item.Id && played.mutate({ itemId: item.Id, isPlayed }))}>
                    {isPlayed ? `Mark ${labels.undone}` : `Mark ${labels.done}`}
                </button>
            )}
            <button type='button' role='menuitem' className='khylo-card-menu__item' onClick={run(() => item.Id && favorite.mutate({ itemId: item.Id, isFavorite }))}>
                {isFavorite ? 'Remove from your watchlist' : 'Add to your watchlist'}
            </button>
            {user?.Policy?.IsAdministrator && item.Id && (
                <button type='button' role='menuitem' className='khylo-card-menu__item' onClick={run(() => openMetadataEditor(item.Id!))}>
                    Edit details and artwork
                </button>
            )}
            {onRemoveFromContinue && (
                <>
                    <div className='khylo-card-menu__divider' />
                    <button type='button' role='menuitem' className='khylo-card-menu__item khylo-card-menu__item--danger' onClick={run(onRemoveFromContinue)}>
                        {labels.remove}
                    </button>
                </>
            )}
        </div>
    );
};

/** Draws the open card menu (one host in the app shell). A click elsewhere, Escape or scrolling closes it. */
export const KhyloCardMenuHost: FC = () => {
    const [ current, setCurrent ] = useState<MenuState | null>(state);

    useEffect(() => {
        listeners.add(setCurrent);
        const onDown = (e: MouseEvent) => {
            if (!(e.target as HTMLElement | null)?.closest?.('.khylo-card-menu')) closeCardMenu();
        };
        const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeCardMenu();
        const onScroll = () => closeCardMenu();
        document.addEventListener('mousedown', onDown);
        document.addEventListener('keydown', onKey);
        window.addEventListener('scroll', onScroll, { capture: true, passive: true });
        window.addEventListener('blur', onScroll);
        return () => {
            listeners.delete(setCurrent);
            document.removeEventListener('mousedown', onDown);
            document.removeEventListener('keydown', onKey);
            window.removeEventListener('scroll', onScroll, { capture: true });
            window.removeEventListener('blur', onScroll);
        };
    }, []);

    if (!current) return null;
    return createPortal(<CardMenu key={`${current.item.Id}-${current.x}-${current.y}`} {...current} />, document.body);
};
