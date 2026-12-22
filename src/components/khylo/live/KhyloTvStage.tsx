// The top of Khylo TV: the channel you point at, large, and what's on every channel beside it.
import React, { type FC } from 'react';
import classNames from 'classnames';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';

import { KhyloButton } from '../ui/KhyloButton';
import { KhyloChannelEmblem } from './KhyloChannelEmblem';
import { KhyloProgramPicture, getCurrentProgram, getMinutesLeft, getProgramProgress } from './KhyloNowCard';
import { formatClockTime, getProgramSubtitle, getProgramTitle, type LiveChannel, type LiveChannelProgram } from './liveChannelsApi';

const channelLine = (channel: LiveChannel) => `${channel.Number}  ${channel.Name}${channel.Category ? `  ·  ${channel.Category}` : ''}`;

interface StageProps {
    channel: LiveChannel;
    program?: LiveChannelProgram;
    now: number;
    isTuning: boolean;
    onWatch: () => void;
    onInfo: () => void;
}

export const KhyloTvStage: FC<StageProps> = ({ channel, program, now, isTuning, onWatch, onInfo }) => {
    const isOn = Boolean(program && Date.parse(program.StartUtc) <= now && Date.parse(program.EndUtc) > now);
    const next = program && channel.Programs.find(p => Date.parse(p.StartUtc) >= Date.parse(program.EndUtc) - 1000);
    const facts = program && [
        getProgramSubtitle(program),
        program.OfficialRating,
        `${formatClockTime(program.StartUtc)} – ${formatClockTime(program.EndUtc)}`
    ].filter(Boolean).join('  ·  ');

    return (
        // The whole picture switches the channel on with a mouse; the white button is the one for the keyboard
        // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
        <div className='khylo-tv__stage' onClick={onWatch}>
            {program && <KhyloProgramPicture program={program} width={1280} scene />}
            {program && <span className={classNames('khylo-tv__chip', { 'khylo-tv__chip--live': isOn })}>{isOn ? 'Live on Khylo TV' : 'Coming up'}</span>}
            <KhyloChannelEmblem channel={channel} className='khylo-tv__emblem' />

            <div className='khylo-tv__words'>
                <span className='khylo-tv__channel'>{channelLine(channel)}</span>
                <h2>{program ? getProgramTitle(program) : 'Nothing scheduled'}</h2>
                {facts && <p className='khylo-tv__facts'>{facts}</p>}
                {program?.Overview && <p className='khylo-tv__story'>{program.Overview}</p>}
                {program && isOn && (
                    <div className='khylo-tv__progress'>
                        <span><span style={{ width: `${getProgramProgress(program, now)}%` }} /></span>
                        <small>{`Started ${formatClockTime(program.StartUtc)}  ·  ${getMinutesLeft(program, now)} min left`}</small>
                        {next && <small>{`Next: ${getProgramTitle(next)} at ${formatClockTime(next.StartUtc)}`}</small>}
                    </div>
                )}
                {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions */}
                <div className='khylo-tv__actions' onClick={e => e.stopPropagation()}>
                    <KhyloButton variant='primary' size='lg' icon={<PlayArrowIcon />} disabled={isTuning} onClick={onWatch}>
                        {isTuning ? 'Tuning in…' : `Watch ${channel.Name}`}
                    </KhyloButton>
                    <KhyloButton variant='icon' size='lg' icon={<InfoOutlinedIcon />} onClick={onInfo} title='About this channel' aria-label={`About ${channel.Name}`} />
                </div>
            </div>
        </div>
    );
};

interface OnNowListProps {
    channels: LiveChannel[];
    now: number;
    pointedId?: string;
    onPoint: (channelId: string) => void;
    onTune: (channel: LiveChannel) => void;
}

/** Every channel, and what's on it now. */
export const KhyloOnNowList: FC<OnNowListProps> = ({ channels, now, pointedId, onPoint, onTune }) => (
    <section className='khylo-tv__now' aria-label='On now'>
        <header>
            <h2>On now</h2>
            <span>{`${channels.length} ${channels.length === 1 ? 'channel' : 'channels'}`}</span>
        </header>
        <div className='khylo-tv__list'>
            {channels.map(channel => {
                const program = getCurrentProgram(channel, now);
                return (
                    <button
                        key={channel.Id}
                        type='button'
                        className={classNames('khylo-tv__row', { 'khylo-tv__row--on': channel.Id === pointedId })}
                        onMouseEnter={() => onPoint(channel.Id)}
                        onFocus={() => onPoint(channel.Id)}
                        onClick={() => onTune(channel)}
                    >
                        <span className='khylo-tv__thumb'>
                            {program ? (
                                <KhyloProgramPicture program={program} width={320}><KhyloChannelEmblem channel={channel} /></KhyloProgramPicture>
                            ) : <KhyloChannelEmblem channel={channel} />}
                            {program && <span><span style={{ width: `${getProgramProgress(program, now)}%` }} /></span>}
                        </span>
                        <span className='khylo-tv__row-words'>
                            <small>{channelLine(channel)}</small>
                            <strong>{program ? getProgramTitle(program) : 'Nothing scheduled'}</strong>
                            {program && <span>{`${getMinutesLeft(program, now)} min left`}</span>}
                        </span>
                    </button>
                );
            })}
        </div>
    </section>
);
