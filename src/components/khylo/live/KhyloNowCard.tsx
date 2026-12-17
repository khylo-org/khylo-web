import React, { useState, type FC } from 'react';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';

import { useApi } from 'hooks/useApi';
import { KhyloChannelEmblem } from './KhyloChannelEmblem';
import { getProgramTitle, type LiveChannel, type LiveChannelProgram } from './liveChannelsApi';
import './KhyloNowCard.scss';

/** What's on a channel at this moment (the server sends the programmes around it too). */
export const getCurrentProgram = (channel: LiveChannel, now: number): LiveChannelProgram | undefined =>
    channel.Programs?.find(p => Date.parse(p.StartUtc) <= now && Date.parse(p.EndUtc) > now);

export const getNextProgram = (channel: LiveChannel, now: number): LiveChannelProgram | undefined =>
    channel.Programs?.find(p => Date.parse(p.StartUtc) > now);

/** How far through a programme is, 0 to 100 */
export const getProgramProgress = (program: LiveChannelProgram, now: number): number => {
    const start = Date.parse(program.StartUtc);
    return Math.min(100, Math.max(0, (now - start) / (Date.parse(program.EndUtc) - start) * 100));
};

export const getMinutesLeft = (program: LiveChannelProgram, now: number): number =>
    Math.max(1, Math.round((Date.parse(program.EndUtc) - now) / 60_000));

/**
 * A programme's picture: the show's or film's wide cover, then a scene from it, then the episode's own still. The server
 * doesn't say which of these exist (a large picture asks for the `scene` first), so each is tried in turn; with none, what is passed as children shows instead.
 */
export const KhyloProgramPicture: FC<{ program: LiveChannelProgram; width: number; scene?: boolean; children?: React.ReactNode }> = ({ program, width, scene = false, children }) => {
    const { api } = useApi();
    const titleId = program.SeriesId || program.ItemId;
    const wide = [ `${titleId}/Images/Thumb`, `${titleId}/Images/Backdrop/0` ];
    const pictures = [ ...(scene ? wide.reverse() : wide), ...(program.SeriesId ? [ `${program.ItemId}/Images/Primary` ] : []) ];
    const [ failed, setFailed ] = useState({ id: program.ItemId, count: 0 });
    const at = failed.id === program.ItemId ? failed.count : 0;

    if (!api || at >= pictures.length) return <>{children}</>;
    return (
        <img
            key={pictures[at]}
            src={`${api.basePath}/Items/${pictures[at]}?maxWidth=${width}`}
            alt=''
            loading='lazy'
            onError={() => setFailed({ id: program.ItemId, count: at + 1 })}
        />
    );
};

interface KhyloNowCardProps {
    channel: LiveChannel;
    program: LiveChannelProgram;
    now: number;
    onTune: (channel: LiveChannel) => void;
}

/** A Khylo TV channel and what's on it right now. Clicking it switches the channel on, where the programme is. */
export const KhyloNowCard: FC<KhyloNowCardProps> = ({ channel, program, now, onTune }) => {
    const title = getProgramTitle(program);
    return (
        <button type='button' className='khylo-now-card' onClick={() => onTune(channel)} aria-label={`Watch ${title}, live on ${channel.Name}`}>
            <span className='khylo-now-card__art'>
                <KhyloProgramPicture program={program} width={560}>
                    <span className='khylo-now-card__name-only'>{title}</span>
                </KhyloProgramPicture>
                <KhyloChannelEmblem channel={channel} className='khylo-now-card__channel' />
                <span className='khylo-now-card__live'>Live</span>
                <span className='khylo-now-card__play' aria-hidden='true'><PlayArrowIcon /></span>
                <span className='khylo-now-card__progress'><span style={{ width: `${getProgramProgress(program, now)}%` }} /></span>
            </span>
            <span className='khylo-now-card__title'>{title}</span>
            <span className='khylo-now-card__line'>{`${channel.Number}  ${channel.Name}  ·  ${getMinutesLeft(program, now)} min left`}</span>
        </button>
    );
};
