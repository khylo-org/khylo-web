import React, { type FC } from 'react';

import { MusicPlayButton } from './MusicKit';
import { useMusicBarTitle } from './musicBarTitle';
import './MusicTopBarTitle.scss';

/** The page's name and a small play button in the top bar, once a music page's header has scrolled away. */
export const MusicTopBarTitle: FC = () => {
    const bar = useMusicBarTitle();
    if (!bar) return null;
    return (
        <div className='mk-bartitle'>
            <MusicPlayButton size={38} flat label={`Play ${bar.title}`} playing={bar.playing} onClick={bar.onPlay} />
            <span className='mk-bartitle__name' title={bar.title}>{bar.title}</span>
        </div>
    );
};
