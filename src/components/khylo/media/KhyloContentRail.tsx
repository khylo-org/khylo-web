import React, { useCallback, useEffect, useRef, useState, type FC, type ReactNode } from 'react';
import classNames from 'classnames';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';

import type { BaseItemDto } from '@khylo/sdk/lib/generated-client/models/base-item-dto';
import { KhyloMediaCard, type KhyloCardVariant } from './KhyloMediaCard';
import { KhyloSkeleton } from '../ui/KhyloSkeleton';
import './KhyloContentRail.scss';

const SKELETONS = [ 0, 1, 2, 3, 4, 5, 6 ];

export interface KhyloRowProps {
    id?: string;
    title: string;
    subtitle?: string;
    /** "Show all", to the right of the heading */
    onShowAll?: () => void;
    headerAction?: ReactNode;
    variant?: KhyloCardVariant;
    className?: string;
    children: ReactNode;
}

/**
 * A row you can move along: its heading, then whatever it holds. Point at it and a shaded strip with a chevron shows at
 * each end that has more; Shift and the wheel, a trackpad or a finger move it too. The plain wheel is left to the page.
 */
export const KhyloRow: FC<KhyloRowProps> = ({ id, title, subtitle, onShowAll, headerAction, variant = 'poster', className, children }) => {
    const trackRef = useRef<HTMLDivElement>(null);
    const [ more, setMore ] = useState({ left: false, right: false });

    const check = useCallback(() => {
        const el = trackRef.current;
        if (!el) return;
        const left = el.scrollLeft > 6;
        const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 6;
        setMore(prev => (prev.left === left && prev.right === right ? prev : { left, right }));
    }, []);

    useEffect(() => {
        check();
        const el = trackRef.current;
        if (!el) return;
        const observer = new ResizeObserver(check);
        observer.observe(el);
        return () => observer.disconnect();
    }, [ check, children ]);

    const page = (direction: 1 | -1) => {
        const el = trackRef.current;
        const isCalm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        el?.scrollBy({ left: direction * el.clientWidth * 0.8, behavior: isCalm ? 'auto' : 'smooth' });
    };

    return (
        <section id={id} className={classNames('khylo-row', `khylo-row--${variant}`, className)} aria-label={title}>
            <div className='khylo-row__head'>
                <h2 className='khylo-row__title'>{title}</h2>
                {subtitle && <p className='khylo-row__subtitle'>{subtitle}</p>}
                <span className='khylo-row__space' />
                {headerAction}
                {onShowAll && (
                    <button type='button' className='khylo-row__all' onClick={onShowAll} aria-label={`Show all: ${title}`}>
                        Show all
                    </button>
                )}
            </div>
            <div className='khylo-row__view'>
                <div ref={trackRef} className='khylo-row__track' onScroll={check}>
                    {children}
                </div>
                {more.left && (
                    <button type='button' tabIndex={-1} className='khylo-row__edge khylo-row__edge--left' onClick={() => page(-1)} aria-label='Back along this row'>
                        <ChevronLeftIcon />
                    </button>
                )}
                {more.right && (
                    <button type='button' tabIndex={-1} className='khylo-row__edge khylo-row__edge--right' onClick={() => page(1)} aria-label='Further along this row'>
                        <ChevronRightIcon />
                    </button>
                )}
            </div>
        </section>
    );
};

export interface KhyloContentRailProps extends Omit<KhyloRowProps, 'children'> {
    items?: BaseItemDto[];
    isLoading?: boolean;
    emptyMessage?: string;
    onItemClick?: (item: BaseItemDto) => void;
    onRemoveFromContinue?: (item: BaseItemDto, mode: 'episode' | 'series') => void;
    showMediaTypeBadge?: boolean;
}

/** A row of titles. With nothing in it, the row isn't there at all (unless it has something to say about that). */
export const KhyloContentRail: FC<KhyloContentRailProps> = ({
    items,
    isLoading = false,
    emptyMessage,
    onItemClick,
    onRemoveFromContinue,
    showMediaTypeBadge,
    variant = 'poster',
    ...row
}) => {
    const hasItems = Boolean(items?.length);
    if (!isLoading && !hasItems && !emptyMessage) return null;

    const isWide = variant === 'continue' || variant === 'wide' || variant === 'photo' || variant === 'collection';
    const ratio = isWide ? '16:9' : variant === 'square' ? '1:1' : '2:3';

    return (
        <KhyloRow variant={variant} {...row}>
            {isLoading && !hasItems && SKELETONS.map(n => (
                <div key={n} className='khylo-row__item'>
                    <KhyloSkeleton variant='card' aspectRatio={ratio} />
                </div>
            ))}
            {items?.map(item => (
                <div key={item.Id} className='khylo-row__item'>
                    <KhyloMediaCard
                        item={item}
                        variant={variant}
                        onItemClick={onItemClick}
                        onRemoveFromContinue={onRemoveFromContinue}
                        showMediaTypeBadge={showMediaTypeBadge}
                    />
                </div>
            ))}
            {!isLoading && !hasItems && <p className='khylo-row__empty'>{emptyMessage}</p>}
        </KhyloRow>
    );
};
