import React, { useState, type FC } from 'react';
import type { BaseItemDto } from '@khylo/sdk/lib/generated-client/models/base-item-dto';
import Dialog from '@mui/material/Dialog';
import FiberManualRecordIcon from '@mui/icons-material/FiberManualRecord';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import RepeatIcon from '@mui/icons-material/Repeat';

import { useApi } from 'hooks/useApi';
import { KhyloButton } from '../ui/KhyloButton';
import {
    cancelRecording,
    cancelSeriesRecording,
    formatClock,
    formatDayAndTime,
    getProgramImageUrl,
    getProgramSubtitle,
    isAiring,
    recordProgram
} from './liveTvApi';
import './KhyloLiveTvView.scss';

export interface KhyloProgramSheetProps {
    program: BaseItemDto;
    channel?: BaseItemDto;
    now: number;
    canRecord: boolean;
    onWatch: () => void;
    /** Called after a recording is scheduled or cancelled, so the guide can refresh. */
    onChanged: () => void;
    onClose: () => void;
}

/** A programme's options: watch it (if it's on now), record it, record every episode. */
export const KhyloProgramSheet: FC<KhyloProgramSheetProps> = ({ program, channel, now, canRecord, onWatch, onChanged, onClose }) => {
    const { api } = useApi();
    const [ artFailed, setArtFailed ] = useState(false);
    const [ busy, setBusy ] = useState<'one' | 'series' | null>(null);
    const [ error, setError ] = useState<string | null>(null);

    const art = artFailed ? null : getProgramImageUrl(api, program, 900);
    const subtitle = getProgramSubtitle(program);
    const onNow = isAiring(program, now);
    const isRecording = Boolean(program.TimerId);
    const isSeriesRecording = Boolean(program.SeriesTimerId);

    const run = async (kind: 'one' | 'series', action: () => Promise<void>, failure: string) => {
        if (!api) return;
        setBusy(kind);
        setError(null);
        try {
            await action();
            onChanged();
        } catch {
            setError(failure);
        } finally {
            setBusy(null);
        }
    };

    const toggleOne = () => run(
        'one',
        () => (isRecording ? cancelRecording(api!, program.TimerId!) : recordProgram(api!, program.Id!, false)),
        isRecording ? 'Couldn’t cancel the recording.' : 'Couldn’t schedule the recording.'
    );
    const toggleSeries = () => run(
        'series',
        () => (isSeriesRecording ? cancelSeriesRecording(api!, program.SeriesTimerId!) : recordProgram(api!, program.Id!, true)),
        isSeriesRecording ? 'Couldn’t cancel the series recording.' : 'Couldn’t schedule the series recording.'
    );

    const kinds = [
        program.IsMovie && 'Movie',
        program.IsSports && 'Sports',
        program.IsNews && 'News',
        program.IsKids && 'Kids',
        program.IsLive && 'Live',
        program.IsPremiere && 'Premiere'
    ].filter(Boolean) as string[];

    const when = onNow ?
        `On now, until ${formatClock(program.EndDate)}` :
        `${formatDayAndTime(program.StartDate)} – ${formatClock(program.EndDate)}`;

    return (
        <Dialog
            open
            onClose={onClose}
            aria-labelledby='khylo-program-title'
            slotProps={{ paper: { className: 'khylo-program', sx: { width: 500, maxWidth: 'calc(100vw - 32px)' } } }}
        >
            {art && <img className='khylo-program__art' src={art} alt='' onError={() => setArtFailed(true)} />}
            <div className='khylo-program__body'>
                <h2 id='khylo-program-title'>{program.Name}</h2>
                <p className='khylo-program__facts'>
                    {[ channel?.Name, when, subtitle, ...kinds, program.OfficialRating ].filter(Boolean).join('  ·  ')}
                </p>
                {program.Overview && <p className='khylo-program__story'>{program.Overview}</p>}

                {onNow && <KhyloButton variant='primary' size='lg' icon={<PlayArrowIcon />} onClick={onWatch} fullWidth>Watch now</KhyloButton>}
                {canRecord && (
                    <KhyloButton
                        size='lg'
                        icon={<FiberManualRecordIcon className='khylo-program__dot' />}
                        onClick={() => { toggleOne().catch(() => undefined); }}
                        disabled={busy !== null}
                        fullWidth
                    >
                        {isRecording ? 'Cancel this recording' : 'Record this'}
                    </KhyloButton>
                )}
                {canRecord && (program.IsSeries || isSeriesRecording) && (
                    <KhyloButton size='lg' icon={<RepeatIcon />} onClick={() => { toggleSeries().catch(() => undefined); }} disabled={busy !== null} fullWidth>
                        {isSeriesRecording ? 'Stop recording this series' : 'Record every episode'}
                    </KhyloButton>
                )}
                {error && <p className='khylo-program__error' role='alert'>{error}</p>}
                <KhyloButton variant='ghost' onClick={onClose} fullWidth>Close</KhyloButton>
            </div>
        </Dialog>
    );
};
