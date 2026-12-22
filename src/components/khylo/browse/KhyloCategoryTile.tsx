import React, { type FC } from 'react';
import type { BaseItemDto } from '@khylo/sdk/lib/generated-client/models/base-item-dto';
import { useApi } from 'hooks/useApi';
import { getHeroImageUrl, getItemImageUrl } from '../media/mediaUtils';
import './KhyloCategoryTile.scss';

// A colour for each category, shown under the artwork and wherever there is none. The same ones as in the Windows app.
const KNOWN: [string[], string][] = [
    [ [ 'sci' ], '#1f5fbf' ], [ [ 'action' ], '#b0242b' ], [ [ 'adventure' ], '#1f8a63' ], [ [ 'animation', 'anime' ], '#d2457a' ],
    [ [ 'comedy' ], '#e08a1e' ], [ [ 'crime' ], '#7a6230' ], [ [ 'documentary' ], '#4e6b7a' ], [ [ 'drama' ], '#7b3a9e' ],
    [ [ 'family', 'kids', 'children' ], '#3fa34d' ], [ [ 'fantasy' ], '#2f8c9c' ], [ [ 'history' ], '#9c6a2e' ], [ [ 'horror' ], '#6e0a12' ],
    [ [ 'music' ], '#b43bb8' ], [ [ 'mystery' ], '#3d3fa8' ], [ [ 'romance' ], '#c4466e' ], [ [ 'thriller', 'suspense' ], '#3c5866' ],
    [ [ 'war' ], '#5e6b2a' ], [ [ 'western' ], '#a4502a' ], [ [ 'reality' ], '#c9733a' ], [ [ 'news', 'talk' ], '#325a92' ], [ [ 'sport' ], '#168c88' ]
];
const OTHERS = [ '#3d5a80', '#7a4b8c', '#2f7d6d', '#8c5a2e', '#5a6b2f', '#8c2f4b' ];

const tintOf = (name: string) => {
    const key = name.toLowerCase();
    const known = KNOWN.find(([ words ]) => words.some(word => key.includes(word)));
    if (known) return known[1];
    let h = 0;
    for (let i = 0; i < key.length; i++) h = ((h * 31) + key.charCodeAt(i)) % 997;
    return OTHERS[h % OTHERS.length];
};

/** Has a landscape picture of its own, so it can front a category */
export const hasWidePicture = (item: BaseItemDto) => Boolean(item.BackdropImageTags?.length || item.ImageTags?.Thumb);

interface KhyloCategoryTileProps {
    name: string;
    count: number;
    feature?: BaseItemDto;
    onOpen: () => void;
}

/** One category of a library: fronted by one of its own titles, with its name and how many titles it holds. */
export const KhyloCategoryTile: FC<KhyloCategoryTileProps> = ({ name, count, feature, onOpen }) => {
    const { api } = useApi();
    const picture = feature ? getHeroImageUrl(api, feature, 640) ?? (feature.ImageTags?.Thumb ? getItemImageUrl(api, feature, 'thumb', 640) : null) : null;
    return (
        <button type='button' className='khylo-category' style={{ backgroundColor: tintOf(name) }} onClick={onOpen}>
            {picture && <img src={picture} alt='' loading='lazy' />}
            <span className='khylo-category__words'>
                <strong>{name}</strong>
                <span>{`${count.toLocaleString()} ${count === 1 ? 'title' : 'titles'}`}</span>
            </span>
        </button>
    );
};
