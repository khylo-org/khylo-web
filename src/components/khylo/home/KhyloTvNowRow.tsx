import React, { useEffect, useState, type FC } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';

import { useApi } from 'hooks/useApi';
import { KhyloRow } from '../media/KhyloContentRail';
import { KhyloNowCard, getCurrentProgram } from '../live/KhyloNowCard';
import { tuneInToLiveChannel } from '../live/liveChannelPlayback';
import { getLiveGuide, type LiveChannel } from '../live/liveChannelsApi';
import { useLiveChannelsEnabled } from '../live/useLiveChannelsEnabled';

// Often enough for the bars to keep moving and the next programme to take over by itself
const REFRESH_MS = 30_000;

/** "On Khylo TV right now": every channel with what's on it, joined where it is. */
export const KhyloTvNowRow: FC = () => {
    const { api, user } = useApi();
    const navigate = useNavigate();
    const isOn = useLiveChannelsEnabled();
    const [ now, setNow ] = useState(Date.now);
    const [ error, setError ] = useState<string | null>(null);

    const { data: channels } = useQuery({
        queryKey: [ 'KhyloTvNow', user?.Id ],
        queryFn: () => {
            const start = new Date();
            start.setMinutes(start.getMinutes() < 30 ? 0 : 30, 0, 0);
            return getLiveGuide(api!, start, 3);
        },
        refetchInterval: REFRESH_MS,
        enabled: Boolean(api && user?.Id && isOn === true)
    });

    useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), REFRESH_MS);
        return () => clearInterval(timer);
    }, []);

    const tune = (channel: LiveChannel) => {
        setError(null);
        tuneInToLiveChannel(api!, channel.Id).catch(err => {
            console.error('[KhyloTvNowRow] tuning failed', err);
            setError(`${channel.Name} couldn’t start. Try again in a moment.`);
        });
    };

    const cards = (isOn === true ? channels ?? [] : []).flatMap(channel => {
        const program = getCurrentProgram(channel, now);
        return program ? [ { channel, program } ] : [];
    });
    if (cards.length === 0) return null;

    return (
        <KhyloRow id='khylo-tv-now' title='On Khylo TV right now' subtitle={error ?? 'Join a channel where it is'} variant='continue' onShowAll={() => navigate('/live')}>
            {cards.map(({ channel, program }) => (
                <div key={channel.Id} className='khylo-row__item'>
                    <KhyloNowCard channel={channel} program={program} now={now} onTune={tune} />
                </div>
            ))}
        </KhyloRow>
    );
};
