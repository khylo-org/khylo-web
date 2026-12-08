import React, { type FC } from 'react';
import classNames from 'classnames';

import { getKhyloWindowApi, isKhyloDesktopPreview } from 'utils/khyloDesktop';
import './KhyloWindowControls.scss';

export interface KhyloWindowControlsProps {
    /** Pinned to the top right corner of the window, for pages that have no top bar (sign-in, Who's watching) */
    floating?: boolean;
    className?: string;
}

/**
 * Minimize, maximize and close for the Khylo Windows app, drawn in Khylo's own title bar.
 * Only shown when the Windows app offers window controls (or in a browser preview of the desktop layout).
 */
export const KhyloWindowControls: FC<KhyloWindowControlsProps> = ({ floating, className }) => {
    const api = getKhyloWindowApi();
    if (!api && !isKhyloDesktopPreview()) return null;

    return (
        <div className={classNames('khylo-window-controls', { 'khylo-window-controls--floating': floating }, className)}>
            <button
                type='button'
                className='khylo-window-controls__btn'
                aria-label='Minimize'
                title='Minimize'
                onClick={() => api?.minimize?.()}
            >
                <svg width='10' height='10' viewBox='0 0 10 10' aria-hidden='true'><path d='M0 5h10' stroke='currentColor' strokeWidth='1' /></svg>
            </button>
            <button
                type='button'
                className='khylo-window-controls__btn'
                aria-label='Maximize'
                title='Maximize'
                onClick={() => api?.toggleMaximize?.()}
            >
                <svg width='10' height='10' viewBox='0 0 10 10' aria-hidden='true'><rect x='0.5' y='0.5' width='9' height='9' rx='1.5' fill='none' stroke='currentColor' strokeWidth='1' /></svg>
            </button>
            <button
                type='button'
                className='khylo-window-controls__btn khylo-window-controls__btn--close'
                aria-label='Close'
                title='Close'
                onClick={() => api?.close?.()}
            >
                <svg width='10' height='10' viewBox='0 0 10 10' aria-hidden='true'><path d='M0.5 0.5l9 9M9.5 0.5l-9 9' stroke='currentColor' strokeWidth='1' /></svg>
            </button>
        </div>
    );
};

const EDGES = [ 'top', 'bottom', 'left', 'right', 'top-left', 'top-right', 'bottom-left', 'bottom-right' ];

/** Thin invisible strips along the window's edges and corners: dragging one resizes the window, like any Windows app. */
export const KhyloResizeEdges: FC = () => {
    const api = getKhyloWindowApi();
    if (!api?.startSystemResize) return null;
    return (
        <>
            {EDGES.map(edge => (
                <div
                    key={edge}
                    className={`khylo-resize-edge khylo-resize-edge--${edge}`}
                    aria-hidden='true'
                    onMouseDown={e => {
                        if (e.button !== 0) return;
                        e.preventDefault();
                        api.startSystemResize?.(edge);
                    }}
                />
            ))}
        </>
    );
};

/** Lets the empty parts of Khylo's title bar move the window, and a double click maximize it, like a normal title bar. */
export function windowDragHandlers() {
    const api = getKhyloWindowApi();
    if (!api) return {};
    const isEmptySpot = (target: EventTarget | null) =>
        !(target as HTMLElement | null)?.closest?.('button, a, input, select, textarea, [role="menu"], [role="dialog"], [data-no-drag]');
    return {
        onMouseDown: (e: React.MouseEvent) => {
            if (e.button === 0 && e.detail === 1 && isEmptySpot(e.target)) api.startSystemMove?.();
        },
        onDoubleClick: (e: React.MouseEvent) => {
            if (isEmptySpot(e.target)) api.toggleMaximize?.();
        }
    };
}
