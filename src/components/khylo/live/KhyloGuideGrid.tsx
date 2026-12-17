// The TV guide: channels down the side, programmes placed by time. Khylo TV and Live TV both use it.
import React, { memo, useEffect, useMemo, useRef, type FC, type MouseEvent, type ReactNode, type RefObject } from 'react';
import classNames from 'classnames';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import StarIcon from '@mui/icons-material/Star';
import './KhyloGuideGrid.scss';

export const GUIDE_HOURS = 6;
const SLOT_MINUTES = 30;
const PX_PER_MINUTE = 7;
const MINUTE_MS = 60_000;
const SLOT_MS = SLOT_MINUTES * MINUTE_MS;
/** "Earlier" and "Later" move the guide this far */
const STEP_MS = 2 * 60 * MINUTE_MS;
const TIMELINE_PX = GUIDE_HOURS * 60 * PX_PER_MINUTE;
const SLOTS = Array.from({ length: (GUIDE_HOURS * 60) / SLOT_MINUTES }, (_, i) => i);

const clock = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

/** The half hour the guide starts at, `offset` steps of two hours from now */
export const guideStart = (now: number, offset = 0) => (Math.floor(now / SLOT_MS) * SLOT_MS) + (offset * STEP_MS);
export const guideEnd = (startMs: number) => startMs + (GUIDE_HOURS * 60 * MINUTE_MS);

export interface GuideProgram {
    key: string;
    startMs: number;
    endMs: number;
    title: string;
    /** "S2 · E5 · Pilot" */
    detail?: string;
    isRecording?: boolean;
    isNew?: boolean;
}

export interface GuideRow {
    id: string;
    number: string;
    name: string;
    logo: ReactNode;
    isFavorite?: boolean;
    programs: GuideProgram[];
}

interface GuideHandlers {
    /** The mouse (or the keyboard) is on a channel, or on one of its programmes */
    onPoint: (channelId: string, programKey?: string) => void;
    onChannel: (channelId: string) => void;
    onProgram: (channelId: string, programKey: string) => void;
    onChannelMenu?: (channelId: string, e: MouseEvent) => void;
    /** What clicking a channel does, for screen readers: "Watch" or "About" */
    channelAction: string;
}

interface RowProps {
    row: GuideRow;
    startMs: number;
    now: number;
    isPointed: boolean;
    handlers: RefObject<GuideHandlers | null>;
}

const Row = memo<RowProps>(({ row, startMs, now, isPointed, handlers }) => {
    const endMs = guideEnd(startMs);
    const point = (key?: string) => handlers.current?.onPoint(row.id, key);
    return (
        <div className={classNames('khylo-guide__row', { 'khylo-guide__row--pointed': isPointed })}>
            <button
                type='button'
                className='khylo-guide__channel'
                onClick={() => handlers.current?.onChannel(row.id)}
                onMouseEnter={() => point()}
                onFocus={() => point()}
                onContextMenu={e => {
                    if (!handlers.current?.onChannelMenu) return;
                    e.preventDefault();
                    handlers.current.onChannelMenu(row.id, e);
                }}
                aria-label={`${handlers.current?.channelAction ?? ''} ${row.number} ${row.name}`.trim()}
            >
                <span className='khylo-guide__number'>{row.number}</span>
                {row.logo}
                <span className='khylo-guide__name' title={row.name}>{row.name}</span>
                {row.isFavorite && <StarIcon className='khylo-guide__favorite' titleAccess='Favorite' />}
            </button>

            <div className='khylo-guide__programs' style={{ width: TIMELINE_PX }}>
                {row.programs.map(program => {
                    const from = Math.max(program.startMs, startMs);
                    const to = Math.min(program.endMs, endMs);
                    if (!(to > from)) return null;
                    const isOn = program.startMs <= now && program.endMs > now;
                    const width = ((to - from) / MINUTE_MS * PX_PER_MINUTE) - 4;
                    const start = clock(program.startMs);
                    const line = [ start, program.isNew && 'New', program.detail ].filter(Boolean).join('  ·  ');
                    return (
                        <button
                            key={program.key}
                            type='button'
                            className={classNames('khylo-guide__program', {
                                'khylo-guide__program--on': isOn,
                                'khylo-guide__program--over': program.endMs <= now,
                                'khylo-guide__program--narrow': width < 170,
                                'khylo-guide__program--tiny': width < 120
                            })}
                            style={{ left: ((from - startMs) / MINUTE_MS * PX_PER_MINUTE) + 2, width: Math.max(4, width) }}
                            onClick={() => handlers.current?.onProgram(row.id, program.key)}
                            onMouseEnter={() => point(program.key)}
                            onFocus={() => point(program.key)}
                            title={[ program.title, program.detail, `${start} – ${clock(program.endMs)}` ].filter(Boolean).join('\n')}
                        >
                            {isOn && <span className='khylo-guide__gone' style={{ width: `${(now - from) / (to - from) * 100}%` }} />}
                            <span className='khylo-guide__words'>
                                <strong>
                                    {program.isRecording && <span className='khylo-guide__recording' role='img' aria-label='Recording' />}
                                    {program.title}
                                </strong>
                                <small>{line}</small>
                            </span>
                        </button>
                    );
                })}
            </div>
        </div>
    );
});
Row.displayName = 'GuideRow';

interface KhyloGuideGridProps extends GuideHandlers {
    rows: GuideRow[];
    startMs: number;
    now: number;
    pointedId?: string;
    gridRef?: RefObject<HTMLDivElement>;
    onScroll?: (scrollTop: number) => void;
}

/** Hold Shift and scroll, or drag sideways, to move along the times. */
export const KhyloGuideGrid: FC<KhyloGuideGridProps> = ({ rows, startMs, now, pointedId, gridRef, onScroll, ...own }) => {
    const innerRef = useRef<HTMLDivElement>(null);
    const ref = gridRef ?? innerRef;
    // The rows keep the same handlers for good, so pointing at one doesn't redraw all the others
    const handlers = useRef<GuideHandlers | null>(own);
    handlers.current = own;

    // Earlier and Later start at the left again; the half hour ticking over doesn't move anything
    const step = useRef(startMs);
    useEffect(() => {
        if (Math.abs(startMs - step.current) > SLOT_MS) ref.current?.scrollTo({ left: 0 });
        step.current = startMs;
    }, [ startMs, ref ]);

    const times = useMemo(() => SLOTS.map(i => startMs + (i * SLOT_MS)), [startMs]);
    const nowPx = (now - startMs) / MINUTE_MS * PX_PER_MINUTE;
    const showsNow = nowPx >= 0 && nowPx <= TIMELINE_PX;

    return (
        <div className='khylo-guide' ref={ref} onScroll={onScroll ? e => onScroll(e.currentTarget.scrollTop) : undefined} role='group' aria-label='Guide'>
            <div className='khylo-guide__inner' style={{ width: `calc(var(--khylo-guide-col) + ${TIMELINE_PX}px)` }}>
                <div className='khylo-guide__ruler'>
                    <span className='khylo-guide__corner' />
                    <div className='khylo-guide__times' style={{ width: TIMELINE_PX }}>
                        {times.map(time => <span key={time} style={{ width: SLOT_MINUTES * PX_PER_MINUTE }}>{clock(time)}</span>)}
                        {showsNow && <i style={{ left: nowPx }} />}
                    </div>
                </div>
                {showsNow && <span className='khylo-guide__now' style={{ left: `calc(var(--khylo-guide-col) + ${nowPx}px)` }} aria-hidden='true' />}
                {rows.map(row => <Row key={row.id} row={row} startMs={startMs} now={now} isPointed={row.id === pointedId} handlers={handlers} />)}
            </div>
        </div>
    );
};

/** Earlier, Now and Later, for the top of a guide. */
export const GuidePager: FC<{ offset: number; onChange: (offset: number) => void; max?: number }> = ({ offset, onChange, max = 9 }) => (
    <div className='khylo-guide-pager' role='group' aria-label='Guide times'>
        <button type='button' disabled={offset <= 0} onClick={() => onChange(offset - 1)}><ChevronLeftIcon />Earlier</button>
        {offset > 0 && <button type='button' onClick={() => onChange(0)}>Now</button>}
        <button type='button' disabled={offset >= max} onClick={() => onChange(offset + 1)}>Later<ChevronRightIcon /></button>
    </div>
);
