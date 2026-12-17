import React, { useState, type FC } from 'react';
import type { BaseItemDto } from '@khylo/sdk/lib/generated-client/models/base-item-dto';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import StarIcon from '@mui/icons-material/Star';
import StarBorderIcon from '@mui/icons-material/StarBorder';

import { useApi } from 'hooks/useApi';
import { shownChannelNumber } from 'utils/channelNumber';
import { KhyloButton } from '../ui/KhyloButton';
import { formatClock, getChannelLogoUrl, getProgramImageUrl, getProgramSubtitle, isAiring } from './liveTvApi';

interface KhyloGuideHeroProps {
    channel: BaseItemDto;
    /** What you point at in the guide, else what's on now */
    program?: BaseItemDto;
    now: number;
    isFavorite: boolean;
    onWatch: () => void;
    onToggleFavorite: () => void;
}

/**
 * The programme you point at in the Live TV guide. Small on purpose: the words on the left, and its picture on the right shown
 * whole (a poster stays a poster, a scene stays a scene), never stretched across the page and cropped.
 */
export const KhyloGuideHero: FC<KhyloGuideHeroProps> = ({ channel, program, now, isFavorite, onWatch, onToggleFavorite }) => {
    const { api } = useApi();
    const [ failedArt, setFailedArt ] = useState<string | null>(null);

    const art = getProgramImageUrl(api, program, 720);
    const logo = getChannelLogoUrl(api, channel, 120);
    const startMs = Date.parse(program?.StartDate ?? '');
    const endMs = Date.parse(program?.EndDate ?? '');
    const isOn = Boolean(program && isAiring(program, now));
    const isRecording = Boolean(program?.TimerId || program?.SeriesTimerId);
    const facts = program && [ getProgramSubtitle(program), `${formatClock(program.StartDate)} – ${formatClock(program.EndDate)}` ].filter(Boolean).join('  ·  ');
    const badges = [ program?.IsPremiere && 'New', program?.OfficialRating ].filter(Boolean);
    const favoriteLabel = isFavorite ? 'In your favorites. Click to remove' : 'Add this channel to your favorites';

    return (
        <section className='khylo-guide-hero' aria-label='What you are pointing at'>
            <div className='khylo-guide-hero__words'>
                <div className='khylo-guide-hero__channel'>
                    {isOn && <span className='khylo-guide-hero__chip'>On now</span>}
                    {program && startMs > now && <span className='khylo-guide-hero__chip khylo-guide-hero__chip--later'>Coming up</span>}
                    {logo && <img src={logo} alt='' />}
                    <span>{[ shownChannelNumber(channel.ChannelNumber ?? channel.Number), channel.Name ].filter(Boolean).join('  ')}</span>
                </div>
                <h2>{program?.Name ?? 'No guide information'}</h2>
                {program && (
                    <p className='khylo-guide-hero__facts'>
                        {badges.map(badge => <span key={String(badge)} className='khylo-guide-hero__badge'>{badge}</span>)}
                        {isRecording && <span className='khylo-guide-hero__recording'>Recording</span>}
                        <span>{facts}</span>
                    </p>
                )}
                {program?.Overview && <p className='khylo-guide-hero__story'>{program.Overview}</p>}
                {isOn && (
                    <div className='khylo-guide-hero__progress'>
                        <span><span style={{ width: `${(now - startMs) / (endMs - startMs) * 100}%` }} /></span>
                        {`${Math.max(1, Math.round((endMs - now) / 60_000))} min left`}
                    </div>
                )}
                <div className='khylo-guide-hero__buttons'>
                    <KhyloButton variant='primary' size='lg' icon={<PlayArrowIcon />} onClick={onWatch}>{`Watch ${channel.Name ?? ''}`}</KhyloButton>
                    <KhyloButton
                        variant='icon'
                        size='lg'
                        active={isFavorite}
                        icon={isFavorite ? <StarIcon /> : <StarBorderIcon />}
                        onClick={onToggleFavorite}
                        aria-label={favoriteLabel}
                        title={favoriteLabel}
                    />
                </div>
            </div>
            <div className='khylo-guide-hero__art'>
                {art && art !== failedArt ?
                    <img key={art} src={art} alt='' onError={() => setFailedArt(art)} /> :
                    <span>{logo ? <img src={logo} alt='' /> : channel.Name}</span>}
            </div>
        </section>
    );
};
