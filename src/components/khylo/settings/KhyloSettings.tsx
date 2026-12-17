// The pieces a settings page is made of, the same as in the Windows app
import React, { type FC, type PropsWithChildren, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

import Page from 'components/Page';
import globalize from 'lib/globalize';
import { SETTINGS_HOME } from './KhyloSettingsNav';
import './KhyloSettings.scss';

/** Back to the list of sections, for phones: on wider windows the list is beside the page. */
export const SettingsBackLink: FC = () => (
    <Link to={SETTINGS_HOME} className='khylo-settings-back-link'>{`← ${globalize.translate('Settings')}`}</Link>
);

interface SettingsPageProps {
    id: string;
    title: string;
    lead?: ReactNode;
    isHome?: boolean;
    shouldAutoFocus?: boolean;
}

export const SettingsPage: FC<PropsWithChildren<SettingsPageProps>> = ({ id, title, lead, isHome, shouldAutoFocus, children }) => (
    <Page id={id} title={title} className='khylo-settings-page noSecondaryNavPage' shouldAutoFocus={shouldAutoFocus}>
        {!isHome && <SettingsBackLink />}
        <h1 className='khylo-settings-page__title'>{title}</h1>
        {lead && <p className='khylo-settings-page__lead'>{lead}</p>}
        {children}
    </Page>
);

interface SettingsCardProps {
    title: ReactNode;
    detail?: ReactNode;
    /** A picture or mark in front of the words */
    lead?: ReactNode;
}

/** One setting: what it is on the left, its switch, list or button on the right. */
export const SettingsCard: FC<PropsWithChildren<SettingsCardProps>> = ({ title, detail, lead, children }) => (
    <div className='khylo-set'>
        {lead}
        <div className='khylo-set__words'>
            <strong>{title}</strong>
            {detail && <span>{detail}</span>}
        </div>
        {children && <div className='khylo-set__control'>{children}</div>}
    </div>
);
