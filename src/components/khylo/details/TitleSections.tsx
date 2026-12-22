// The sections under the top of a title's page: episodes, the people in it, what it is and what the file holds.
import React, { useState, type FC, type MouseEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import CheckIcon from '@mui/icons-material/Check';
import CloseIcon from '@mui/icons-material/Close';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';

import type { BaseItemDto } from '@khylo/sdk/lib/generated-client/models/base-item-dto';
import { BaseItemKind } from '@khylo/sdk/lib/generated-client/models/base-item-kind';
import { useApi } from 'hooks/useApi';
import { openCardMenu } from '../desktop/KhyloCardMenu';
import { hasMouse } from '../desktop/pointer';
import { KhyloRow } from '../media/KhyloContentRail';
import { formatTicksToDuration, getItemImageUrl, getPlaybackPercentage } from '../media/mediaUtils';

/** One button with the season showing; it opens the list of all of them, so a show with thirty seasons is as easy as one with two. */
export const SeasonPicker: FC<{ seasons: BaseItemDto[]; current: string; onPick: (id: string) => void }> = ({ seasons, current, onPick }) => {
    const [ anchor, setAnchor ] = useState<HTMLElement | null>(null);
    const season = seasons.find(s => s.Id === current);

    if (seasons.length < 2) return <span className='khylo-details__season-only'>{season?.Name}</span>;
    return (
        <>
            <button
                type='button'
                className='khylo-details__season'
                onClick={e => setAnchor(e.currentTarget)}
                aria-haspopup='listbox'
                aria-expanded={Boolean(anchor)}
                aria-label={`Season: ${season?.Name ?? ''}`}
            >
                <span>{season?.Name}</span>
                <ExpandMoreIcon />
            </button>
            <Menu
                anchorEl={anchor}
                open={Boolean(anchor)}
                onClose={() => setAnchor(null)}
                // Eight seasons show at once; the rest scroll
                slotProps={{ paper: { sx: { minWidth: 260, maxHeight: 8 * 44 + 16, mt: 0.5 } } }}
            >
                {seasons.map(s => (
                    <MenuItem
                        key={s.Id}
                        selected={s.Id === current}
                        onClick={() => {
                            setAnchor(null);
                            onPick(s.Id!);
                        }}
                        sx={{ gap: 2, minHeight: 44, whiteSpace: 'normal' }}
                    >
                        <span style={{ flex: 1 }}>{s.Name}</span>
                        {s.ChildCount != null && <small style={{ opacity: 0.6 }}>{s.ChildCount}</small>}
                        <CheckIcon sx={{ fontSize: 17, visibility: s.Id === current ? 'visible' : 'hidden' }} />
                    </MenuItem>
                ))}
            </Menu>
        </>
    );
};

interface EpisodeRowProps {
    episode: BaseItemDto;
    /** Started, and not taken off Continue watching on this page */
    isInProgress: boolean;
    onPlay: (episode: BaseItemDto) => void;
    onRemoveFromContinue: (episode: BaseItemDto) => void;
}

/** One episode: its number, a still, its name and length, and what it's about. Clicking it plays it. */
export const EpisodeRow: FC<EpisodeRowProps> = ({ episode, isInProgress, onPlay, onRemoveFromContinue }) => {
    const { api } = useApi();
    const navigate = useNavigate();
    const still = episode.ImageTags?.Primary ? getItemImageUrl(api, episode, 'primary', 480) : null;
    const isWatched = Boolean(episode.UserData?.Played);
    const own = (action: () => void) => (e: MouseEvent) => {
        e.stopPropagation();
        action();
    };

    return (
        <div
            className='khylo-episode'
            role='button'
            tabIndex={0}
            aria-label={`Play ${episode.IndexNumber != null ? `episode ${episode.IndexNumber}, ` : ''}${episode.Name ?? ''}`}
            onClick={() => onPlay(episode)}
            onKeyDown={e => {
                if (e.key === 'Enter' && e.target === e.currentTarget) onPlay(episode);
            }}
            onContextMenu={e => {
                if (!hasMouse()) return;
                e.preventDefault();
                openCardMenu({
                    item: episode,
                    x: e.clientX,
                    y: e.clientY,
                    onRemoveFromContinue: isInProgress ? () => onRemoveFromContinue(episode) : undefined
                });
            }}
        >
            <span className='khylo-episode__number'>{episode.IndexNumber || '•'}</span>
            <span className='khylo-episode__still'>
                {still && <img src={still} alt='' loading='lazy' />}
                <span className='khylo-episode__play' aria-hidden='true'><PlayArrowIcon /></span>
                {isInProgress && <span className='khylo-episode__progress'><span style={{ width: `${getPlaybackPercentage(episode)}%` }} /></span>}
            </span>
            <div className='khylo-episode__words'>
                <div className='khylo-episode__head'>
                    <strong>{episode.Name}</strong>
                    {episode.RunTimeTicks ? <span>{formatTicksToDuration(episode.RunTimeTicks)}</span> : null}
                    {isWatched && <CheckIcon titleAccess='Watched' />}
                </div>
                {episode.Overview && <p>{episode.Overview}</p>}
            </div>
            <div className='khylo-episode__tools'>
                {isInProgress && (
                    <button type='button' onClick={own(() => onRemoveFromContinue(episode))} title='Remove from Continue watching' aria-label={`Remove ${episode.Name ?? 'this episode'} from Continue watching`}>
                        <CloseIcon />
                    </button>
                )}
                <button type='button' onClick={own(() => navigate(`/details?id=${episode.Id}`))} title='More about this' aria-label={`More about ${episode.Name ?? 'this episode'}`}>
                    <InfoOutlinedIcon />
                </button>
            </div>
        </div>
    );
};

// Cast first, then the people behind the camera
const PEOPLE_ORDER = [ 'Actor', 'GuestStar', 'Director', 'Writer', 'Producer', 'Composer' ];
const orderOf = (type?: string | null) => {
    const at = PEOPLE_ORDER.indexOf(type ?? '');
    return at < 0 ? PEOPLE_ORDER.length : at;
};

/** Everyone in it and behind it, as a row of portraits. */
export const PeopleRow: FC<{ item: BaseItemDto; title: string }> = ({ item, title }) => {
    const { api } = useApi();
    const people = [ ...(item.People ?? []) ].sort((a, b) => orderOf(a.Type) - orderOf(b.Type)).slice(0, 40);
    if (people.length === 0) return null;
    return (
        <KhyloRow title={title} className='khylo-details__people'>
            {people.map((person, i) => (
                <div key={`${person.Id}-${i}`} className='khylo-row__item khylo-person'>
                    <span className='khylo-person__face'>
                        {person.PrimaryImageTag && api ? (
                            <img src={`${api.basePath}/Items/${person.Id}/Images/Primary?maxWidth=240&tag=${person.PrimaryImageTag}`} alt='' loading='lazy' />
                        ) : person.Name?.[0]}
                    </span>
                    <strong>{person.Name}</strong>
                    <span>{person.Role || person.Type}</span>
                </div>
            ))}
        </KhyloRow>
    );
};

const namesOf = (item: BaseItemDto, type: string) => item.People?.filter(p => p.Type === type).map(p => p.Name).filter(Boolean).join(', ') ?? '';

const formatSize = (bytes?: number | null) => {
    if (!bytes) return '';
    const gb = bytes / 1024 ** 3;
    return gb >= 1 ? `${gb.toFixed(1)} GB` : `${Math.round(bytes / 1024 ** 2)} MB`;
};

/** "4K", "1080p" and so on, from the picture's size */
export const describeResolution = (width?: number | null, height?: number | null): string => {
    if (!width && !height) return '';
    const w = width ?? 0;
    const h = height ?? 0;
    if (w >= 3200 || h >= 1800) return '4K';
    if (w >= 1800 || h >= 1000) return '1080p';
    if (w >= 1200 || h >= 700) return '720p';
    return h ? `${h}p` : 'SD';
};

/** The details (who made it, when, where) and what the file holds. */
export const TitleFacts: FC<{ item: BaseItemDto }> = ({ item }) => {
    const isSeries = item.Type === BaseItemKind.Series;
    const isBoxSet = item.Type === BaseItemKind.BoxSet;
    const source = item.MediaSources?.[0];
    const streams = source?.MediaStreams ?? item.MediaStreams ?? [];
    const video = streams.find(s => s.Type === 'Video');
    const named = (type: string) => [ ...new Set(streams.filter(s => s.Type === type).map(s => s.DisplayTitle || s.Language || s.Codec || '').filter(Boolean)) ];

    const facts = [
        { label: 'Directed by', value: namesOf(item, 'Director') },
        { label: 'Written by', value: namesOf(item, 'Writer') },
        { label: isSeries ? 'Network' : 'Studio', value: item.Studios?.map(s => s.Name).filter(Boolean).join(', ') },
        { label: 'Released', value: item.PremiereDate ? new Date(item.PremiereDate).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }) : item.ProductionYear?.toString() },
        { label: 'Genres', value: item.Genres?.join(', ') },
        { label: 'Rated', value: item.OfficialRating },
        { label: 'Runtime', value: isSeries ? '' : formatTicksToDuration(item.RunTimeTicks) },
        { label: 'Country', value: item.ProductionLocations?.join(', ') },
        { label: 'Original title', value: item.OriginalTitle && item.OriginalTitle !== item.Name ? item.OriginalTitle : '' }
    ].filter(f => f.value);

    const picture = video && [
        describeResolution(video.Width, video.Height),
        video.Codec?.toUpperCase(),
        video.VideoRangeType && String(video.VideoRangeType) !== 'SDR' && String(video.VideoRangeType) !== 'Unknown' ? video.VideoRangeType : '',
        video.BitRate ? `${(video.BitRate / 1_000_000).toFixed(1)} Mbps` : ''
    ].filter(Boolean).join('  ·  ');
    const subtitles = named('Subtitle');
    const file = isSeries || isBoxSet ? [] : [
        { label: 'Video', lines: picture ? [ picture ] : [] },
        { label: 'Audio', lines: named('Audio') },
        { label: 'Subtitles', lines: subtitles.length > 0 || !picture ? subtitles : [ 'None' ] },
        { label: 'File', lines: [ [ source?.Container?.split(',')[0].toUpperCase(), formatSize(source?.Size) ].filter(Boolean).join('  ·  ') ].filter(Boolean) }
    ].filter(f => f.lines.length > 0);

    if (facts.length === 0 && file.length === 0) return null;
    return (
        <section className='khylo-details__section' aria-label='Details'>
            <h2>Details</h2>
            {facts.length > 0 && (
                <dl className='khylo-details__facts'>
                    {facts.map(f => <div key={f.label}><dt>{f.label}</dt><dd>{f.value}</dd></div>)}
                </dl>
            )}
            {file.length > 0 && (
                <dl className='khylo-details__file'>
                    {file.map(f => <div key={f.label}><dt>{f.label}</dt>{f.lines.map(line => <dd key={line}>{line}</dd>)}</div>)}
                </dl>
            )}
        </section>
    );
};
