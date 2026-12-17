import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type FC } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import classNames from 'classnames';
import type { BaseItemDto } from '@khylo/sdk/lib/generated-client/models/base-item-dto';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import SearchIcon from '@mui/icons-material/Search';
import GridViewIcon from '@mui/icons-material/GridView';

import { useApi } from 'hooks/useApi';
import { shownChannelNumber } from 'utils/channelNumber';
import { playMediaItem } from '../media/mediaUtils';
import { KhyloButton } from '../ui/KhyloButton';
import { KhyloSegment } from '../ui/KhyloSegment';
import { GuidePager, KhyloGuideGrid, guideEnd, guideStart, type GuideRow } from '../live/KhyloGuideGrid';
import { KhyloGuideHero } from './KhyloGuideHero';
import { GUIDE_PAGE_SIZE, loadGuideSession, saveGuideSession } from './guideSession';
import { logoToneFor, type LogoTone } from './logoTone';
import { KhyloMultiView } from './KhyloMultiView';
import { KhyloProgramSheet } from './KhyloProgramSheet';
import { KhyloRecordings, RECORDINGS_QUERY_KEY } from './KhyloRecordings';
import {
    LIVE_TV_CATEGORIES,
    getChannelLogoUrl,
    getChannels,
    getProgramSubtitle,
    getPrograms,
    isAiring,
    setChannelFavorite,
    type LiveTvCategory
} from './liveTvApi';
import '../live/KhyloLiveGuide.scss';
import '../live/KhyloChannelEmblem.scss';
import './KhyloLiveTvView.scss';

const REFRESH_MS = 5 * 60_000;

/** A channel's logo on the same tile as Live Channels' network logos, or its initials. */
const ChannelLogo: FC<{ channel: BaseItemDto }> = ({ channel }) => {
    const { api } = useApi();
    const [ failed, setFailed ] = useState(false);
    // White logos (made for a dark screen) vanish on the light tile, so they get a dark one
    const [ tone, setTone ] = useState<LogoTone>('light');
    const logo = failed ? null : getChannelLogoUrl(api, channel);
    if (logo) {
        return (
            <span className={classNames('khylo-channel-emblem khylo-channel-emblem--logo khylo-channel-emblem--sm', { 'khylo-channel-emblem--logo-dark': tone === 'dark' })} aria-hidden='true'>
                <img src={logo} alt='' loading='lazy' onError={() => setFailed(true)} onLoad={event => setTone(logoToneFor(event.currentTarget))} />
            </span>
        );
    }
    const initials = (channel.Name ?? '').replace(/[^A-Za-z0-9 ]/g, '').split(' ').filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();
    return (
        <span className='khylo-channel-emblem khylo-channel-emblem--wordmark khylo-channel-emblem--sm' aria-hidden='true'>
            <span className='khylo-channel-emblem__wordmark'>{initials || 'TV'}</span>
        </span>
    );
};

const VIEWS: { id: 'guide' | 'recordings'; label: string }[] = [
    { id: 'guide', label: 'Guide' },
    { id: 'recordings', label: 'Recordings' }
];

const ADMIN_SETUP_TEXT = 'Add your IPTV playlist or an HDHomeRun tuner in the admin dashboard to start watching live TV.';
const VIEWER_SETUP_TEXT = 'Ask the server’s administrator to add an IPTV service or tuner.';

/** Shown when the server has no channels at all. */
const LiveTvNotSetUp: FC<{ isAdmin: boolean }> = ({ isAdmin }) => {
    const navigate = useNavigate();
    return (
        <div className='khylo-tv khylo-tv--empty'>
            <h1>Live TV isn’t set up yet</h1>
            <p>{isAdmin ? ADMIN_SETUP_TEXT : VIEWER_SETUP_TEXT}</p>
            {isAdmin && <KhyloButton variant='primary' onClick={() => navigate('/dashboard/livetv')}>Set up Live TV</KhyloButton>}
        </div>
    );
};

export const KhyloLiveTvView: FC = () => {
    const { api, user } = useApi();
    const queryClient = useQueryClient();
    const [ now, setNow ] = useState(() => Date.now());
    // Coming back from watching a channel puts the guide where it was left: the channels loaded, the category and search, the
    // highlighted channel and how far down the list was scrolled
    const restored = useRef(loadGuideSession(user?.Id));
    const [ view, setView ] = useState<'guide' | 'recordings'>(restored.current?.view ?? 'guide');
    const [ category, setCategory ] = useState<LiveTvCategory>(restored.current?.category ?? 'all');
    const [ search, setSearch ] = useState(restored.current?.search ?? '');
    const [ visibleCount, setVisibleCount ] = useState(restored.current?.visibleCount ?? GUIDE_PAGE_SIZE);
    const [ selectedId, setSelectedId ] = useState<string | null>(restored.current?.selectedId ?? null);
    const gridRef = useRef<HTMLDivElement>(null);
    const pendingScroll = useRef(restored.current?.scrollTop ?? 0);
    const lastFilter = useRef(`${restored.current?.category ?? 'all'}|${restored.current?.search ?? ''}`);
    const [ pointedProgramId, setPointedProgramId ] = useState<string | undefined>();
    const [ sheetProgram, setSheetProgram ] = useState<BaseItemDto | null>(null);
    const [ offset, setOffset ] = useState(0);
    const [ menu, setMenu ] = useState<{ channel: BaseItemDto; x: number; y: number } | null>(null);
    const [ isMultiViewOpen, setIsMultiViewOpen ] = useState(false);
    const [ multiViewChannels, setMultiViewChannels ] = useState<BaseItemDto[]>([]);
    const canRecord = Boolean(user?.Policy?.EnableLiveTvManagement);

    useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), 30_000);
        return () => clearInterval(timer);
    }, []);

    // A new category or search starts again at the first page (the restored one is not new)
    useEffect(() => {
        const filter = `${category}|${search}`;
        if (filter === lastFilter.current) return;
        lastFilter.current = filter;
        setVisibleCount(GUIDE_PAGE_SIZE);
        pendingScroll.current = 0;
        saveGuideSession(user?.Id, { scrollTop: 0 });
    }, [ category, search, user?.Id ]);

    useEffect(() => {
        saveGuideSession(user?.Id, { view, category, search, visibleCount, selectedId });
    }, [ user?.Id, view, category, search, visibleCount, selectedId ]);

    const windowStartMs = guideStart(now, offset);
    const windowEndMs = guideEnd(windowStartMs);

    // Typing pauses briefly before searching, so each keystroke doesn't hit the server
    const [ searchTerm, setSearchTerm ] = useState('');
    useEffect(() => {
        const timer = setTimeout(() => setSearchTerm(search.trim()), 250);
        return () => clearTimeout(timer);
    }, [search]);

    const { data: channelPage, isLoading: isChannelsLoading, isError, refetch } = useQuery({
        queryKey: [ 'KhyloLiveTvChannels', user?.Id, category, searchTerm, visibleCount ],
        queryFn: () => getChannels(api!, user!.Id!, category, visibleCount, searchTerm),
        enabled: Boolean(api && user?.Id),
        staleTime: 5 * 60_000,
        placeholderData: keepPreviousData
    });
    const channels = channelPage?.items;
    const totalChannels = channelPage?.total ?? 0;
    const pageChannels = useMemo(() => channels ?? [], [channels]);

    // Once the channels that were showing are back, scroll to where the list was
    useLayoutEffect(() => {
        const grid = gridRef.current;
        if (!grid || pendingScroll.current <= 0 || pageChannels.length === 0) return;
        const wanted = Math.min(restored.current?.visibleCount ?? GUIDE_PAGE_SIZE, totalChannels);
        if (pageChannels.length < wanted) return;
        grid.scrollTop = pendingScroll.current;
        pendingScroll.current = 0;
    }, [ pageChannels.length, totalChannels, view ]);
    const pageIds = useMemo(() => pageChannels.map(c => c.Id!).filter(Boolean), [pageChannels]);

    const { data: programs } = useQuery({
        queryKey: [ 'KhyloLiveTvPrograms', user?.Id, windowStartMs, pageIds.join(',') ],
        queryFn: () => getPrograms(api!, user!.Id!, pageIds, new Date(windowStartMs), new Date(windowEndMs)),
        enabled: Boolean(api && user?.Id && pageIds.length),
        staleTime: 60_000,
        refetchInterval: REFRESH_MS,
        placeholderData: keepPreviousData
    });

    const programsByChannel = useMemo(() => {
        const map = new Map<string, BaseItemDto[]>();
        for (const program of programs ?? []) {
            const list = map.get(program.ChannelId ?? '') ?? [];
            list.push(program);
            map.set(program.ChannelId ?? '', list);
        }
        return map;
    }, [programs]);

    const selected = useMemo(
        () => pageChannels.find(c => selectedId !== null && c.Id === selectedId) ?? pageChannels[0],
        [ pageChannels, selectedId ]
    );
    const selectedPrograms = programsByChannel.get(selected?.Id ?? '') ?? [];
    const heroProgram = selectedPrograms.find(p => p.Id === pointedProgramId) ?? selectedPrograms.find(p => isAiring(p, now));

    const rows = useMemo<GuideRow[]>(() => pageChannels.map(channel => ({
        id: channel.Id!,
        number: shownChannelNumber(channel.ChannelNumber ?? channel.Number),
        name: channel.Name ?? '',
        logo: <ChannelLogo channel={channel} />,
        isFavorite: Boolean(channel.UserData?.IsFavorite),
        programs: (programsByChannel.get(channel.Id!) ?? []).map(p => ({
            key: p.Id!,
            startMs: Date.parse(p.StartDate ?? ''),
            endMs: Date.parse(p.EndDate ?? ''),
            title: p.Name ?? '',
            detail: getProgramSubtitle(p),
            isRecording: Boolean(p.TimerId || p.SeriesTimerId),
            isNew: Boolean(p.IsPremiere)
        }))
    })), [ pageChannels, programsByChannel ]);

    const watch = useCallback((channel?: BaseItemDto) => {
        if (channel) playMediaItem(channel);
    }, []);
    const channelById = (id: string) => pageChannels.find(c => c.Id === id);

    const pointTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
    const point = (channelId: string, programId?: string) => {
        clearTimeout(pointTimer.current);
        pointTimer.current = setTimeout(() => {
            setSelectedId(channelId);
            setPointedProgramId(programId);
        }, 120);
    };
    useEffect(() => () => clearTimeout(pointTimer.current), []);

    // A show's options: watch it, record it. With nothing to choose between, it just starts.
    const openProgram = (channelId: string, programId: string) => {
        const program = programsByChannel.get(channelId)?.find(p => p.Id === programId);
        if (!program) return;
        if (isAiring(program, now) && !canRecord) watch(channelById(channelId));
        else setSheetProgram(program);
    };

    const refreshAfterRecording = useCallback(() => {
        void queryClient.invalidateQueries({ queryKey: ['KhyloLiveTvPrograms'] });
        void queryClient.invalidateQueries({ queryKey: [RECORDINGS_QUERY_KEY] });
        setSheetProgram(null);
    }, [queryClient]);

    // Multi View starts with the highlighted channel; closing it stops every stream
    const openMultiView = () => {
        setMultiViewChannels(selected ? [selected] : []);
        setIsMultiViewOpen(true);
    };
    const closeMultiView = useCallback(() => {
        setIsMultiViewOpen(false);
        setMultiViewChannels([]);
    }, []);

    const toggleFavorite = async (channel: BaseItemDto) => {
        if (!api || !user?.Id || !channel.Id) return;
        await setChannelFavorite(api, user.Id, channel.Id, !channel.UserData?.IsFavorite);
        await queryClient.invalidateQueries({ queryKey: ['KhyloLiveTvChannels'] });
    };

    const sheetChannel = channels?.find(c => c.Id === sheetProgram?.ChannelId);
    const remaining = totalChannels - pageChannels.length;

    if (isError && !channelPage) {
        return (
            <div className='khylo-tv khylo-tv--empty'>
                <h1>Live TV isn’t available</h1>
                <p>It couldn’t be loaded. Check that this device can reach your server.</p>
                <KhyloButton variant='primary' onClick={() => void refetch()}>Try again</KhyloButton>
            </div>
        );
    }
    if (!isChannelsLoading && category === 'all' && !searchTerm && totalChannels === 0) {
        return <LiveTvNotSetUp isAdmin={Boolean(user?.Policy?.IsAdministrator)} />;
    }

    return (
        <div className='khylo-tv khylo-livetv'>
            <header className='khylo-tv__header'>
                <h1>Live TV</h1>
                <span>Your channels, live</span>
                <div className='khylo-livetv__places'>
                    <KhyloSegment options={VIEWS} value={view} onChange={setView} label='Live TV' />
                    <KhyloButton variant='primary' icon={<GridViewIcon />} onClick={openMultiView} title='Watch up to four channels at once'>Multi View</KhyloButton>
                </div>
            </header>

            {view === 'recordings' ? <KhyloRecordings canManage={canRecord} /> : (
                <>
                    {selected && (
                        <KhyloGuideHero
                            channel={selected}
                            program={heroProgram}
                            now={now}
                            isFavorite={Boolean(selected.UserData?.IsFavorite)}
                            onWatch={() => watch(selected)}
                            onToggleFavorite={() => { toggleFavorite(selected).catch(() => undefined); }}
                        />
                    )}

                    <div className='khylo-livetv__tools'>
                        <h2>Guide</h2>
                        {channels && <span>{`${totalChannels.toLocaleString()} ${totalChannels === 1 ? 'channel' : 'channels'}`}</span>}
                        <KhyloSegment options={LIVE_TV_CATEGORIES} value={category} onChange={setCategory} label='Channels' />
                        <label className='khylo-livetv__search'>
                            <SearchIcon />
                            <input
                                type='search'
                                value={search}
                                onChange={e => setSearch(e.target.value)}
                                placeholder='Find a channel'
                                aria-label='Find a channel by name or number'
                            />
                        </label>
                        <GuidePager offset={offset} onChange={setOffset} max={84} />
                    </div>

                    {isChannelsLoading && <div className='khylo-tv__loading'><span className='khylo-spinner khylo-spinner--lg' role='status' aria-label='Loading' /></div>}
                    {pageChannels.length === 0 && !isChannelsLoading && (
                        <p className='khylo-livetv__none'>
                            {category === 'favorites' && !searchTerm ?
                                'No favorite channels yet. Point at a channel in the guide and choose the star to add it.' :
                                'No channels match.'}
                        </p>
                    )}
                    {pageChannels.length > 0 && (
                        <KhyloGuideGrid
                            rows={rows}
                            startMs={windowStartMs}
                            now={now}
                            pointedId={selected?.Id}
                            channelAction='Watch'
                            gridRef={gridRef}
                            onScroll={scrollTop => saveGuideSession(user?.Id, { scrollTop })}
                            onPoint={point}
                            onChannel={id => watch(channelById(id))}
                            onProgram={openProgram}
                            onChannelMenu={(id, e) => {
                                const channel = channelById(id);
                                if (channel) setMenu({ channel, x: e.clientX, y: e.clientY });
                            }}
                        />
                    )}

                    {remaining > 0 && (
                        <div className='khylo-livetv__more'>
                            <KhyloButton variant='secondary' onClick={() => setVisibleCount(count => count + GUIDE_PAGE_SIZE)}>
                                {`Show more channels (${remaining.toLocaleString()} more)`}
                            </KhyloButton>
                        </div>
                    )}
                </>
            )}

            <Menu
                open={Boolean(menu)}
                onClose={() => setMenu(null)}
                anchorReference='anchorPosition'
                anchorPosition={menu ? { left: menu.x, top: menu.y } : undefined}
            >
                <MenuItem
                    onClick={() => {
                        watch(menu?.channel);
                        setMenu(null);
                    }}
                >
                    {`Watch ${menu?.channel.Name ?? ''}`}
                </MenuItem>
                <MenuItem
                    onClick={() => {
                        if (menu) toggleFavorite(menu.channel).catch(() => undefined);
                        setMenu(null);
                    }}
                >
                    {menu?.channel.UserData?.IsFavorite ? 'Remove from favorites' : 'Add to favorites'}
                </MenuItem>
            </Menu>

            {isMultiViewOpen && (
                <KhyloMultiView channels={multiViewChannels} onChannelsChange={setMultiViewChannels} onClose={closeMultiView} />
            )}

            {sheetProgram && (
                <KhyloProgramSheet
                    program={sheetProgram}
                    channel={sheetChannel}
                    now={now}
                    canRecord={canRecord}
                    onWatch={() => watch(sheetChannel)}
                    onChanged={refreshAfterRecording}
                    onClose={() => setSheetProgram(null)}
                />
            )}
        </div>
    );
};
