import React, { useId, useState, type FC, type InputHTMLAttributes, type PropsWithChildren, type ReactNode } from 'react';
import VisibilityOffOutlinedIcon from '@mui/icons-material/VisibilityOffOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';

import Page from 'components/Page';
import '../ui/spinner.scss';
import './auth.scss';

interface KhyloAuthPageProps {
    id: string;
    title: ReactNode;
    lead?: ReactNode;
    shouldAutoFocus?: boolean;
}

/** A first-run page: one sheet, exactly in the middle, with nothing else on the page. */
export const KhyloAuthPage: FC<PropsWithChildren<KhyloAuthPageProps>> = ({ id, title, lead, shouldAutoFocus, children }) => (
    <Page id={id} className='standalonePage mainAnimatedPage' shouldAutoFocus={shouldAutoFocus}>
        <div className='khylo-auth'>
            <div className='khylo-auth__sheet'>
                <div className='khylo-auth__main'>
                    <span className='khylo-auth__mark' role='img' aria-label='Khylo' />
                    <h1>{title}</h1>
                    {lead && <p className='khylo-auth__lead'>{lead}</p>}
                    {children}
                </div>
            </div>
        </div>
    </Page>
);

interface KhyloFieldProps extends InputHTMLAttributes<HTMLInputElement> {
    label: string;
    help?: ReactNode;
    invalid?: boolean;
}

/** A text box with its name above it. A password box has an eye to show what was typed. */
export const KhyloField: FC<KhyloFieldProps> = ({ label, help, invalid, type = 'text', id, ...input }) => {
    const ownId = useId();
    const [ isShown, setIsShown ] = useState(false);
    const isSecret = type === 'password';
    const fieldId = id ?? ownId;
    return (
        <div className='khylo-field'>
            <span><label htmlFor={fieldId}>{label}</label></span>
            <span className={isSecret ? 'khylo-field__box khylo-field__box--secret' : 'khylo-field__box'}>
                <input
                    {...input}
                    id={fieldId}
                    type={isSecret && isShown ? 'text' : type}
                    aria-invalid={invalid || undefined}
                    aria-describedby={help ? `${fieldId}-help` : undefined}
                />
                {isSecret && (
                    <button type='button' className='khylo-field__eye' onClick={() => setIsShown(!isShown)} aria-label={isShown ? 'Hide password' : 'Show password'} aria-pressed={isShown}>
                        {isShown ? <VisibilityOffOutlinedIcon fontSize='small' /> : <VisibilityOutlinedIcon fontSize='small' />}
                    </button>
                )}
            </span>
            {help && <small id={`${fieldId}-help`}>{help}</small>}
        </div>
    );
};
