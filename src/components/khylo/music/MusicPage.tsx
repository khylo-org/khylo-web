import React, { type CSSProperties, type FC, type ReactNode } from 'react';
import classNames from 'classnames';

import { MusicCover, MusicWash } from './MusicKit';
import './MusicPage.scss';

/** The title of a page, in black weight, sized by its length so a long one never wraps oddly (two lines at most). */
export function titleSizes(title: string): { wide: number; narrow: number } {
    const n = title.length;
    const pick = (steps: [ number, number ][], last: number) => steps.find(([ upTo ]) => n <= upTo)?.[1] ?? last;
    return {
        wide: pick([ [ 12, 72 ], [ 20, 60 ], [ 32, 48 ] ], 38),
        narrow: pick([ [ 18, 46 ], [ 30, 38 ] ], 30)
    };
}

/** A music page: it scrolls with the window, under the top bar, side margins of 48. */
export const MusicPage: FC<{ children: ReactNode; className?: string; busy?: boolean }> = ({ children, className, busy }) => (
    <div className={classNames('mk-page', className)} aria-busy={busy || undefined}>
        {children}
    </div>
);

/**
 * The header of an album, playlist, artist, genre or decade page: the wash of its colours behind a 232 px cover with a
 * deep shadow (a round portrait for an artist, no cover for a genre), the small label, the title, and a meta line.
 */
export const MusicHeader: FC<{
    label: string;
    title: string;
    meta?: ReactNode;
    cover?: string | null;
    /** A tiny copy of the cover for the wash. */
    washSrc?: string | null;
    /** The wash colour when there is no picture (a genre). */
    hue?: number;
    artist?: boolean;
    noCover?: boolean;
}> = ({ label, title, meta, cover, washSrc, hue, artist, noCover }) => {
    const sizes = titleSizes(title);
    return (
        <>
            <MusicWash variant='header' src={washSrc} name={title} hue={hue} />
            <header className={classNames('mk-head', { 'mk-head--artist': artist, 'mk-head--plain': noCover })}>
                {!noCover && <MusicCover src={cover} name={title} artist={artist} className='mk-head__cover' eager />}
                <div className='mk-head__info'>
                    <div className='mk-head__label'>{label}</div>
                    <h1
                        className='mk-head__title'
                        title={title}
                        style={{ '--mk-title-wide': `${sizes.wide}px`, '--mk-title-narrow': `${sizes.narrow}px` } as CSSProperties}
                    >
                        {title}
                    </h1>
                    {meta && <div className='mk-head__meta'>{meta}</div>}
                </div>
            </header>
        </>
    );
};

/** The row under a header: the big white play button, then bare icons and chips. */
export const MusicActions: FC<{ children: ReactNode }> = ({ children }) => (
    <div className='mk-actions'>{children}</div>
);

/** A titled block of a page (Popular, Albums, About...). */
export const MusicSection: FC<{ title?: string; action?: ReactNode; children: ReactNode; className?: string }> = ({ title, action, children, className }) => (
    <section className={classNames('mk-section', className)}>
        {(title || action) && (
            <div className='mk-section__head'>
                {title && <h2>{title}</h2>}
                {action}
            </div>
        )}
        {children}
    </section>
);

/** One calm faint line where a list would be. */
export const MusicEmpty: FC<{ children: ReactNode }> = ({ children }) => <p className='mk-empty'>{children}</p>;
