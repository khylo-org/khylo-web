import React, { useState, type FC, type MouseEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import classNames from 'classnames';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import CloseIcon from '@mui/icons-material/Close';
import CheckIcon from '@mui/icons-material/Check';
import AlbumIcon from '@mui/icons-material/Album';
import MenuBookIcon from '@mui/icons-material/MenuBook';
import HeadsetIcon from '@mui/icons-material/Headset';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';

import type { BaseItemDto } from '@khylo/sdk/lib/generated-client/models/base-item-dto';
import { BaseItemKind } from '@khylo/sdk/lib/generated-client/models/base-item-kind';
import { useApi } from 'hooks/useApi';
import {
    getCardLine,
    getItemImageUrl,
    getPlaybackPercentage,
    playMediaItem,
    removeFromContinueWatching,
    isEbookMediaItem,
    isAudiobookMediaItem
} from './mediaUtils';
import { shouldShowWhole } from './pictureFit';
import { hasMouse, letGoSoon, pointAt } from '../desktop/pointer';
import { cancelPreviewSoon, closePreview, schedulePreview } from '../desktop/KhyloHoverPreview';
import { openCardMenu } from '../desktop/KhyloCardMenu';
import './KhyloMediaCard.scss';

export type KhyloCardVariant = 'continue' | 'wide' | 'poster' | 'square' | 'book' | 'boxart' | 'collection' | 'photo';

export interface KhyloMediaCardProps {
    item: BaseItemDto;
    variant?: KhyloCardVariant;
    width?: number | string;
    className?: string;
    onItemClick?: (item: BaseItemDto) => void;
    onRemoveFromContinue?: (item: BaseItemDto, mode: 'episode' | 'series') => void;
    /** Shows a small headphones / book badge, for rows that mix audiobooks and books. */
    showMediaTypeBadge?: boolean;
    /** Offers Delete on hover (e.g. collections), when the server says this person may delete it. */
    onDelete?: (item: BaseItemDto) => void;
    /** Libraries: Ctrl+click picks several titles; once some are picked, a plain click does too. */
    onToggleSelect?: (item: BaseItemDto) => void;
    isSelected?: boolean;
    isSelecting?: boolean;
}

// These carry a wide picture and a summary, so they are worth a preview. Music, books and photos are not.
const PREVIEW_TYPES = new Set<BaseItemKind | undefined>([
    BaseItemKind.Movie, BaseItemKind.Series, BaseItemKind.Season, BaseItemKind.Episode, BaseItemKind.BoxSet, BaseItemKind.Video, BaseItemKind.MusicVideo
]);

const MUSIC_TYPES = new Set<BaseItemKind | undefined>([ BaseItemKind.MusicAlbum, BaseItemKind.Audio, BaseItemKind.MusicArtist ]);

/**
 * One title: its picture, then its name and one quiet line. Rest the mouse on it and it grows into a preview; right-click
 * opens its menu. A Continue watching card plays when clicked, and carries a small (i) for the details.
 */
export const KhyloMediaCard: FC<KhyloMediaCardProps> = ({
    item,
    variant = 'poster',
    width,
    className,
    onItemClick,
    onRemoveFromContinue,
    showMediaTypeBadge = false,
    onDelete,
    onToggleSelect,
    isSelected = false,
    isSelecting = false
}) => {
    const { api, user } = useApi();
    const navigate = useNavigate();
    const [ isImageLoaded, setIsImageLoaded ] = useState(false);
    const [ hasImageFailed, setHasImageFailed ] = useState(false);
    const [ isShownWhole, setIsShownWhole ] = useState(false);
    const [ isConfirmingRemove, setIsConfirmingRemove ] = useState(false);
    const [ isRemoved, setIsRemoved ] = useState(false);

    const isContinue = variant === 'continue';
    const playsOnClick = isContinue && !onItemClick;
    const canRemove = isContinue || Boolean(onRemoveFromContinue);
    const progress = getPlaybackPercentage(item);
    const isWatched = Boolean(item.UserData?.Played) && progress === 0;

    const isWide = isContinue || variant === 'wide' || variant === 'collection';
    const imageUrl = getItemImageUrl(api, item, isWide ? 'backdrop' : 'primary', isWide ? 600 : 420);
    const title = (item.Type === BaseItemKind.Episode && item.SeriesName) || item.Name || '';
    const line = getCardLine(item);

    const isAudioBook = isAudiobookMediaItem(item);
    const isBook = isEbookMediaItem(item);
    const isMusic = variant === 'square' || MUSIC_TYPES.has(item.Type);
    const row = isBook ? 'Continue reading' : isAudioBook ? 'Continue listening' : 'Continue watching';

    const openDetails = () => {
        closePreview();
        if (onItemClick) onItemClick(item);
        else if (item.Id) navigate(`/details?id=${item.Id}`);
    };

    const activate = (e: MouseEvent | React.KeyboardEvent) => {
        if (onToggleSelect && (isSelecting || e.ctrlKey || e.metaKey)) {
            closePreview();
            onToggleSelect(item);
        } else if (playsOnClick) {
            playMediaItem(item, { startPositionTicks: item.UserData?.PlaybackPositionTicks || undefined });
        } else {
            openDetails();
        }
    };

    const remove = (mode: 'episode' | 'series') => {
        setIsConfirmingRemove(false);
        setIsRemoved(true);
        if (isBook && item.Id) {
            localStorage.removeItem(`khylo_book_cfi_${item.Id}`);
            localStorage.removeItem(`khylo_book_pct_${item.Id}`);
            localStorage.removeItem(`khylo_book_read_date_${item.Id}`);
        }
        onRemoveFromContinue?.(item, mode);
        void removeFromContinueWatching(api, user?.Id, item, mode);
    };

    // An episode can come off by itself, or with its whole show
    const askRemove = () => {
        if (item.Type === BaseItemKind.Episode && item.SeriesId) setIsConfirmingRemove(true);
        else remove('episode');
    };

    /** A small button on the card: it does its own thing, never the card's */
    const own = (action: () => void) => (e: MouseEvent) => {
        e.stopPropagation();
        closePreview();
        action();
    };

    // Only with a mouse: a finger has no hover, and a long press belongs to the phone
    const mouseHandlers = hasMouse() ? {
        onMouseEnter: (e: MouseEvent<HTMLDivElement>) => {
            pointAt(item);
            if (!playsOnClick && !isSelecting && PREVIEW_TYPES.has(item.Type)) {
                schedulePreview(item, e.currentTarget.querySelector<HTMLElement>('.khylo-card__art') ?? e.currentTarget, imageUrl);
            }
        },
        onMouseLeave: () => {
            letGoSoon();
            cancelPreviewSoon();
        },
        onContextMenu: (e: MouseEvent<HTMLDivElement>) => {
            e.preventDefault();
            openCardMenu({ item, x: e.clientX, y: e.clientY, onRemoveFromContinue: canRemove ? askRemove : undefined });
        }
    } : {};

    if (isRemoved) return null;

    const FallbackIcon = isMusic ? AlbumIcon : isAudioBook ? HeadsetIcon : isBook ? MenuBookIcon : null;

    return (
        <div
            className={classNames('khylo-card', `khylo-card--${variant}`, { 'khylo-card--plays': playsOnClick, 'khylo-card--selected': isSelected }, className)}
            style={width ? { width, flexShrink: 0 } : undefined}
            onClick={activate}
            role='button'
            tabIndex={0}
            aria-label={[ playsOnClick ? `Play ${title}` : title, line ].filter(Boolean).join(', ')}
            aria-pressed={onToggleSelect && isSelecting ? isSelected : undefined}
            onKeyDown={e => {
                if (e.key !== 'Enter' || e.target !== e.currentTarget) return;
                activate(e);
            }}
            {...mouseHandlers}
        >
            <div className='khylo-card__art'>
                {imageUrl && !hasImageFailed ? (
                    <img
                        src={imageUrl}
                        alt=''
                        className={classNames('khylo-card__image', { 'khylo-card__image--loaded': isImageLoaded, 'khylo-card__image--whole': isShownWhole })}
                        onLoad={e => {
                            const image = e.currentTarget;
                            setIsShownWhole(shouldShowWhole(image.naturalWidth, image.naturalHeight, image.clientWidth, image.clientHeight));
                            setIsImageLoaded(true);
                        }}
                        onError={() => setHasImageFailed(true)}
                        loading='lazy'
                    />
                ) : (
                    <div className='khylo-card__fallback'>
                        {FallbackIcon && <FallbackIcon />}
                        <span>{title}</span>
                    </div>
                )}

                {progress > 0 && (
                    <div className='khylo-card__progress'>
                        <span style={{ width: `${progress}%` }} />
                    </div>
                )}
                {playsOnClick && <span className='khylo-card__play' aria-hidden='true'><PlayArrowIcon /></span>}
                {isWatched && !isMusic && !isSelected && <span className='khylo-card__watched' title='Watched'><CheckIcon /></span>}
                {isSelected && <span className='khylo-card__picked'><CheckIcon /></span>}
                {showMediaTypeBadge && (isAudioBook || isBook) && (
                    <span className='khylo-card__kind' title={isAudioBook ? 'Audiobook' : 'Book'}>
                        {isAudioBook ? <HeadsetIcon /> : <MenuBookIcon />}
                    </span>
                )}

                {canRemove && !isConfirmingRemove && (
                    <button type='button' className='khylo-card__corner' onClick={own(askRemove)} title={`Remove from ${row}`} aria-label={`Remove ${title} from ${row}`}>
                        <CloseIcon />
                    </button>
                )}
                {onDelete && item.CanDelete && (
                    <button type='button' className='khylo-card__corner' onClick={own(() => onDelete(item))} title='Delete' aria-label={`Delete ${title}`}>
                        <DeleteOutlineIcon />
                    </button>
                )}

                {isConfirmingRemove && (
                    <div className='khylo-card__confirm' onClick={e => e.stopPropagation()}>
                        <p>{`Remove from ${row}?`}</p>
                        <button type='button' onClick={own(() => remove('episode'))}>This episode</button>
                        <button type='button' onClick={own(() => remove('series'))}>The whole show</button>
                        <button type='button' className='khylo-card__confirm-cancel' onClick={own(() => setIsConfirmingRemove(false))}>Cancel</button>
                    </div>
                )}
            </div>

            <div className='khylo-card__caption'>
                <div className='khylo-card__words'>
                    <div className='khylo-card__name' title={title}>{title}</div>
                    {line && <div className='khylo-card__line' title={line}>{line}</div>}
                </div>
                {playsOnClick && (
                    <button type='button' className='khylo-card__info' onClick={own(openDetails)} title='More about this' aria-label={`More about ${title}`}>
                        <InfoOutlinedIcon />
                    </button>
                )}
            </div>
        </div>
    );
};
