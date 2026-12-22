import React, { useCallback, useEffect, useMemo, useRef, useState, type FC } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { useApi } from 'hooks/useApi';
import { KhyloButton } from '../ui/KhyloButton';
import { KhyloSegment } from '../ui/KhyloSegment';
import { KhyloChannelDrawer } from './KhyloChannelDrawer';
import { KhyloChannelEmblem } from './KhyloChannelEmblem';
import { GUIDE_HOURS, GuidePager, KhyloGuideGrid, guideStart, type GuideRow } from './KhyloGuideGrid';
import { getCurrentProgram } from './KhyloNowCard';
import { KhyloOnNowList, KhyloTvStage } from './KhyloTvStage';
import { setLiveChannelLineup, tuneInToLiveChannel } from './liveChannelPlayback';
import { getLiveGuide, getProgramSubtitle, getProgramTitle, type LiveChannel, type LiveChannelProgram } from './liveChannelsApi';
import { useLiveChannelsEnabled } from './useLiveChannelsEnabled';
import './KhyloLiveGuide.scss';

const ALL_CATEGORY = 'All';
const CATEGORY_ORDER = [ 'TV', 'Movies', 'Networks', 'Collections' ];
const REFRESH_MS = 60_000;
// Long enough that sweeping the mouse across the list to the big picture doesn't change it on the way
const POINT_DELAY_MS = 140;

const keyOf = (program: LiveChannelProgram) => `${program.ItemId}-${program.StartUtc}`;

/**
 * Khylo TV: the always-on channels made from your own library. The channel you point at is shown large, every channel's
 * "on now" is listed beside it, and the guide runs below. Clicking anything joins the channel where it is, mid-programme,
 * like switching on a TV. Nothing here jumps ahead of what's on air.
 */
export const KhyloLiveGuide: FC = () => {
    const { api, user } = useApi();
    const isEnabled = useLiveChannelsEnabled();
    const [ now, setNow ] = useState(() => Date.now());
    const [ category, setCategory ] = useState(ALL_CATEGORY);
    const [ pointed, setPointed ] = useState<{ channelId: string; programKey?: string } | null>(null);
    const [ offset, setOffset ] = useState(0);
    const [ infoChannelId, setInfoChannelId ] = useState<string | null>(null);
    const [ tuningId, setTuningId ] = useState<string | null>(null);
    const [ error, setError ] = useState<string | null>(null);

    useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), 30_000);
        return () => clearInterval(timer);
    }, []);

    // What's on now feeds the big picture and the list, whatever time the guide below is showing
    const nowStartMs = guideStart(now);
    const { data: channels, isLoading, isError, refetch } = useQuery({
        queryKey: [ 'KhyloLiveGuide', user?.Id, nowStartMs ],
        queryFn: () => getLiveGuide(api!, new Date(nowStartMs), GUIDE_HOURS),
        enabled: Boolean(api && user?.Id),
        refetchInterval: REFRESH_MS,
        placeholderData: keepPreviousData
    });
    const startMs = guideStart(now, offset);
    const { data: laterChannels } = useQuery({
        queryKey: [ 'KhyloLiveGuide', user?.Id, startMs ],
        queryFn: () => getLiveGuide(api!, new Date(startMs), GUIDE_HOURS),
        enabled: Boolean(api && user?.Id && offset > 0),
        refetchInterval: REFRESH_MS,
        placeholderData: keepPreviousData
    });

    useEffect(() => {
        if (channels) setLiveChannelLineup(channels);
    }, [channels]);

    const categories = useMemo(() => {
        const present = new Set((channels ?? []).map(c => c.Category));
        return [ ALL_CATEGORY, ...CATEGORY_ORDER.filter(c => present.has(c)) ].map(c => ({ id: c, label: c }));
    }, [channels]);
    const inCategory = useCallback((c: LiveChannel) => category === ALL_CATEGORY || c.Category === category, [category]);
    const visible = useMemo(() => (channels ?? []).filter(inCategory), [ channels, inCategory ]);

    const rows = useMemo<GuideRow[]>(() => (offset > 0 ? laterChannels ?? [] : channels ?? []).filter(inCategory).map(channel => ({
        id: channel.Id,
        number: String(channel.Number),
        name: channel.Name,
        logo: <KhyloChannelEmblem channel={channel} />,
        programs: channel.Programs.map(p => ({
            key: keyOf(p),
            startMs: Date.parse(p.StartUtc),
            endMs: Date.parse(p.EndUtc),
            title: getProgramTitle(p),
            detail: getProgramSubtitle(p)
        }))
    })), [ channels, laterChannels, offset, inCategory ]);

    const selected = visible.find(c => c.Id === pointed?.channelId) ?? visible[0];
    const pointedProgram = pointed?.programKey && selected ?
        [ ...selected.Programs, ...(laterChannels?.find(c => c.Id === selected.Id)?.Programs ?? []) ].find(p => keyOf(p) === pointed.programKey) : undefined;
    const program = selected && (pointedProgram && Date.parse(pointedProgram.EndUtc) > now ? pointedProgram : getCurrentProgram(selected, now));
    const infoChannel = channels?.find(c => c.Id === infoChannelId);

    const pointTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
    const point = (channelId: string, programKey?: string) => {
        clearTimeout(pointTimer.current);
        pointTimer.current = setTimeout(() => setPointed({ channelId, programKey }), POINT_DELAY_MS);
    };
    useEffect(() => () => clearTimeout(pointTimer.current), []);

    const tuneIn = async (channel?: LiveChannel) => {
        if (!api || !channel || tuningId) return;
        setError(null);
        setTuningId(channel.Id);
        try {
            await tuneInToLiveChannel(api, channel.Id);
        } catch (err) {
            console.error('[KhyloTv] tune failed', err);
            setError(`${channel.Name} couldn’t start. Try again in a moment.`);
        } finally {
            setTuningId(null);
        }
    };
    const closeInfo = useCallback(() => setInfoChannelId(null), []);

    if (isEnabled === false || (!isLoading && !channels?.length)) {
        let title = 'No Khylo TV channels yet';
        let text = 'Channels made from your own library show up here once the server has made them.';
        if (isEnabled === false) {
            title = 'Khylo TV is turned off';
            text = 'An administrator has turned it off on this server.';
        } else if (isError) {
            title = 'Khylo TV isn’t available';
            text = 'It couldn’t be loaded. Check that this device can reach your server.';
        }
        return (
            <div className='khylo-tv khylo-tv--empty'>
                <h1>{title}</h1>
                <p>{text}</p>
                {isError && <KhyloButton variant='primary' onClick={() => void refetch()}>Try again</KhyloButton>}
            </div>
        );
    }

    return (
        <div className='khylo-tv'>
            <header className='khylo-tv__header'>
                <h1>Khylo TV</h1>
                <span>Always on, made from your library</span>
                {categories.length > 2 && <KhyloSegment options={categories} value={category} onChange={setCategory} label='Channels' />}
            </header>
            {error && <p className='khylo-tv__error' role='alert'>{error}</p>}

            {isLoading && <div className='khylo-tv__loading'><span className='khylo-spinner khylo-spinner--lg' role='status' aria-label='Loading' /></div>}
            {selected && (
                <>
                    <div className='khylo-tv__top'>
                        <KhyloTvStage
                            channel={selected}
                            program={program}
                            now={now}
                            isTuning={tuningId === selected.Id}
                            onWatch={() => void tuneIn(selected)}
                            onInfo={() => setInfoChannelId(selected.Id)}
                        />
                        <KhyloOnNowList channels={visible} now={now} pointedId={selected.Id} onPoint={point} onTune={channel => void tuneIn(channel)} />
                    </div>

                    <div className='khylo-tv__guide-head'>
                        <h2>Tonight on Khylo TV</h2>
                        <span>Hold Shift and scroll to move along.</span>
                        <GuidePager offset={offset} onChange={setOffset} />
                    </div>
                    <KhyloGuideGrid
                        rows={rows}
                        startMs={startMs}
                        now={now}
                        pointedId={selected.Id}
                        channelAction='About'
                        onPoint={point}
                        onChannel={setInfoChannelId}
                        onProgram={id => void tuneIn(channels?.find(c => c.Id === id))}
                    />
                </>
            )}

            {infoChannel && (
                <KhyloChannelDrawer
                    channel={infoChannel}
                    now={now}
                    isTuning={tuningId === infoChannel.Id}
                    onWatch={() => void tuneIn(infoChannel)}
                    onClose={closeInfo}
                />
            )}
        </div>
    );
};
