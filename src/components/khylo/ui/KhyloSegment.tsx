import React, { type ReactNode } from 'react';
import classNames from 'classnames';
import './KhyloSegment.scss';

export interface KhyloSegmentOption<T extends string> {
    id: T;
    label: ReactNode;
    count?: number;
}

interface KhyloSegmentProps<T extends string> {
    options: KhyloSegmentOption<T>[];
    value: T;
    onChange: (id: T) => void;
    label: string;
    className?: string;
}

/** A set of choices where one is on: white on dark, the same control as in the Windows app. */
export function KhyloSegment<T extends string>({ options, value, onChange, label, className }: KhyloSegmentProps<T>) {
    const move = (e: React.KeyboardEvent<HTMLDivElement>) => {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        const at = options.findIndex(o => o.id === value);
        const next = options[(at + (e.key === 'ArrowRight' ? 1 : -1) + options.length) % options.length];
        e.preventDefault();
        onChange(next.id);
        const buttons = e.currentTarget.querySelectorAll<HTMLButtonElement>('button');
        buttons[options.indexOf(next)]?.focus();
    };

    return (
        <div className={classNames('khylo-segment', className)} role='tablist' aria-label={label} onKeyDown={move}>
            {options.map(option => (
                <button
                    key={option.id}
                    type='button'
                    role='tab'
                    aria-selected={option.id === value}
                    tabIndex={option.id === value ? 0 : -1}
                    className={classNames('khylo-segment__option', { 'khylo-segment__option--on': option.id === value })}
                    onClick={() => onChange(option.id)}
                >
                    {option.label}
                    {option.count != null && <span className='khylo-segment__count'>{option.count.toLocaleString()}</span>}
                </button>
            ))}
        </div>
    );
}
