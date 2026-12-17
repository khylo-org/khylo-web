import classNames from 'classnames';
import React, { useCallback, useEffect, type FC } from 'react';
import { useRouteError } from 'react-router-dom';

import { KhyloButton } from 'components/khylo/ui/KhyloButton';
import loading from 'components/loading/loading';
import Page from 'components/Page';

import './FallbackRoute.scss';

interface ErrorBoundaryParams {
    pageClasses?: string[]
}

/** What shows when a page breaks: a way on, with the technical details folded away under it. */
const ErrorBoundary: FC<ErrorBoundaryParams> = ({
    pageClasses = [ 'libraryPage' ]
}) => {
    const error = useRouteError() as Error;

    useEffect(() => {
        loading.hide();
    }, []);

    const reload = useCallback(() => window.location.reload(), []);
    const goHome = useCallback(() => {
        window.location.hash = '#/home';
        window.location.reload();
    }, []);

    return (
        <Page
            id='errorBoundary'
            className={classNames('mainAnimatedPage', pageClasses)}
        >
            <div className='khylo-notfound'>
                <h1>This page ran into a problem</h1>
                <p>Load it again, or go Home and carry on from there.</p>
                <div className='khylo-notfound__actions'>
                    <KhyloButton variant='primary' onClick={reload}>Try again</KhyloButton>
                    <KhyloButton onClick={goHome}>Home</KhyloButton>
                </div>
                <details>
                    <summary>Technical details</summary>
                    <pre>{error?.stack || `${error?.name}: ${error?.message}`}</pre>
                </details>
            </div>
        </Page>
    );
};

export default ErrorBoundary;
