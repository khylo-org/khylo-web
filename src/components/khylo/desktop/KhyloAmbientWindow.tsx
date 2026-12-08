import React, { useEffect, useState, type FC } from 'react';

import { useApi } from 'hooks/useApi';
import { getItemImageUrl } from '../media/mediaUtils';
import { usePageArt, usePointedItem } from './pointer';
import './KhyloAmbientWindow.scss';

/**
 * Khylo Windows app: the whole window takes its colour from the artwork you point at (or the page's own artwork),
 * as a soft blurred wash behind everything. Two layers cross-fade so a change never flashes.
 */
export const KhyloAmbientWindow: FC = () => {
    const { api } = useApi();
    const pointed = usePointedItem();
    const pageArt = usePageArt();

    const pointedArt = pointed ?
        (getItemImageUrl(api, pointed, 'backdrop', 640) || getItemImageUrl(api, pointed, 'primary', 480)) :
        null;
    const art = pointedArt || pageArt;

    // Two layers: the new picture fades in on top of the old one
    const [ layers, setLayers ] = useState<{ a: string | null; b: string | null; top: 'a' | 'b' }>({ a: null, b: null, top: 'a' });
    useEffect(() => {
        setLayers(prev => {
            const current = prev.top === 'a' ? prev.a : prev.b;
            if (current === art) return prev;
            return prev.top === 'a' ? { a: prev.a, b: art, top: 'b' } : { a: art, b: prev.b, top: 'a' };
        });
    }, [art]);

    return (
        <div className='khylo-ambient-window' aria-hidden='true'>
            {([ 'a', 'b' ] as const).map(key => {
                const url = layers[key];
                return (
                    <div
                        key={key}
                        className='khylo-ambient-window__art'
                        style={{
                            backgroundImage: url ? `url(${url})` : undefined,
                            opacity: layers.top === key && url ? 1 : 0
                        }}
                    />
                );
            })}
            <div className='khylo-ambient-window__shade' />
        </div>
    );
};
