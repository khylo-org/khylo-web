import React, { useCallback, useMemo } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';

import Page from 'components/Page';
import globalize from 'lib/globalize';
import { KhyloButton } from 'components/khylo/ui/KhyloButton';

import './FallbackRoute.scss';

const FallbackRoute = () => {
    const location = useLocation();
    const navigate = useNavigate();
    const goHome = useCallback(() => navigate('/home'), [ navigate ]);

    // Check if the requested path should be redirected
    const to = useMemo(() => {
        const _to = {
            search: location.search,
            hash: location.hash
        };

        // Redirect old wizard paths
        if (RegExp(/^\/wizard[a-z]+\.html/i).test(location.pathname)) {
            return { ..._to, pathname: `/wizard/${location.pathname.slice(7, -5)}` };
        }

        // If a path ends in ".html", redirect to the path with it removed
        if (location.pathname.endsWith('.html')) {
            return { ..._to, pathname: location.pathname.slice(0, -5) };
        }
    }, [ location ]);

    if (to) {
        console.warn('[FallbackRoute] You are using a deprecated URL format. This will stop working in a future Khylo update.');

        return (
            <Navigate
                replace
                to={to}
            />
        );
    }

    return (
        <Page
            id='fallbackPage'
            title={globalize.translate('HeaderPageNotFound')}
            className='mainAnimatedPage libraryPage'
            shouldAutoFocus
        >
            <div className='khylo-notfound'>
                <h1>{globalize.translate('HeaderPageNotFound')}</h1>
                <p>{globalize.translate('PageNotFound')}</p>
                <KhyloButton variant='primary' onClick={goHome}>{globalize.translate('GoHome')}</KhyloButton>
            </div>
        </Page>
    );
};

export default FallbackRoute;
