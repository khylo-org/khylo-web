import React, { useEffect, useState, type FC } from 'react';
import { useNavigate } from 'react-router-dom';
import classNames from 'classnames';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';

import type { BaseItemDto } from '@khylo/sdk/lib/generated-client/models/base-item-dto';
import { BaseItemKind } from '@khylo/sdk/lib/generated-client/models/base-item-kind';
import { useApi } from 'hooks/useApi';
import { KhyloButton } from '../ui/KhyloButton';
import { formatTicksToDuration, getCardLine, getHeroImageUrl, getItemImageUrl, getPlaybackPercentage, playMediaItem } from '../media/mediaUtils';
import { setPageArt } from '../desktop/pointer';
import './KhyloHero.scss';

export interface HeroFeature {
    item: BaseItemDto;
    /** Why it's up here: "Continue watching", "Up next", "Recently added" */
    why: string;
}

/**
 * The feature across the top: what to carry on with, then what's new. It moves on by itself every nine seconds (the bars
 * fill up as it goes), and waits while you point at it or have a button selected.
 */
export const KhyloHero: FC<{ features: HeroFeature[]; isLoading?: boolean }> = ({ features, isLoading = false }) => {
    const { api } = useApi();
    const navigate = useNavigate();
    const [ index, setIndex ] = useState(0);
    const [ missingLogo, setMissingLogo ] = useState<string | null>(null);
    // Only the picture showing and the next one are fetched, so opening Home doesn't queue seven big pictures before the rows
    const [ fetched, setFetched ] = useState<ReadonlySet<number>>(new Set([ 0, 1 ]));

    const count = features.length;
    const current = count > 0 ? Math.min(index, count - 1) : 0;
    const feature = features[current] as HeroFeature | undefined;
    const item = feature?.item;

    useEffect(() => {
        if (count === 0) return;
        setFetched(prev => {
            const next = (current + 1) % count;
            return prev.has(current) && prev.has(next) ? prev : new Set([ ...prev, current, next ]);
        });
    }, [ current, count ]);

    // The page takes its colour from the feature
    const glow = item ? getHeroImageUrl(api, item, 320) : null;
    useEffect(() => {
        setPageArt(glow);
        return () => setPageArt(null);
    }, [glow]);

    if (!item) {
        return isLoading ? <section className='khylo-hero' aria-label='Loading' /> : null;
    }

    const isEpisode = item.Type === BaseItemKind.Episode;
    const title = (isEpisode && item.SeriesName) || item.Name || '';
    const logo = getItemImageUrl(api, item, 'logo', 1000);
    const isResume = getPlaybackPercentage(item) > 0;
    const facts = [
        item.ProductionYear,
        !isEpisode && item.RunTimeTicks ? formatTicksToDuration(item.RunTimeTicks) : null,
        item.CommunityRating ? `★ ${item.CommunityRating.toFixed(1)}` : null,
        item.Genres?.slice(0, 3).join(', ')
    ].filter(Boolean);

    return (
        <section className='khylo-hero' aria-label='Featured'>
            <div className='khylo-hero__art' aria-hidden='true'>
                {features.map((f, i) => {
                    const url = fetched.has(i) ? getHeroImageUrl(api, f.item, 1920) : null;
                    return url && (
                        <img key={f.item.Id} src={url} alt='' className={classNames('khylo-hero__picture', { 'khylo-hero__picture--on': i === current })} />
                    );
                })}
            </div>

            <div className='khylo-hero__words' key={item.Id}>
                <div className='khylo-hero__why'>{feature.why}</div>
                {logo && missingLogo !== logo ? (
                    <h1 className='khylo-hero__logo'><img src={logo} alt={title} onError={() => setMissingLogo(logo)} /></h1>
                ) : (
                    <h1 className='khylo-hero__title'>{title}</h1>
                )}
                {isEpisode && <p className='khylo-hero__episode'>{getCardLine(item)}</p>}
                <div className='khylo-hero__facts'>
                    {item.OfficialRating && <span className='khylo-hero__rating'>{item.OfficialRating}</span>}
                    {facts.map(fact => <span key={String(fact)}>{fact}</span>)}
                </div>
                {item.Overview && <p className='khylo-hero__overview'>{item.Overview}</p>}
                <div className='khylo-hero__buttons'>
                    <KhyloButton
                        variant='primary'
                        size='lg'
                        icon={<PlayArrowIcon />}
                        onClick={() => playMediaItem(item, { startPositionTicks: item.UserData?.PlaybackPositionTicks || undefined })}
                    >
                        {isResume ? 'Resume' : 'Play'}
                    </KhyloButton>
                    <KhyloButton variant='secondary' size='lg' icon={<InfoOutlinedIcon />} onClick={() => navigate(`/details?id=${item.Id}`)}>
                        More info
                    </KhyloButton>
                </div>
            </div>

            {count > 1 && (
                <div className='khylo-hero__bars'>
                    {features.map((f, i) => (
                        <button
                            key={f.item.Id}
                            type='button'
                            className={classNames('khylo-hero__bar', { 'khylo-hero__bar--done': i < current, 'khylo-hero__bar--on': i === current })}
                            onClick={() => setIndex(i)}
                            aria-label={`Show ${f.item.SeriesName ?? f.item.Name ?? `feature ${i + 1}`}`}
                            aria-current={i === current}
                        >
                            {/* The bar filling up is the clock: full means the next feature */}
                            <span onAnimationEnd={() => setIndex((current + 1) % count)} />
                        </button>
                    ))}
                </div>
            )}
        </section>
    );
};
