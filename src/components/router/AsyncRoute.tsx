import React, { type ComponentType, useEffect, useLayoutEffect } from 'react';
import { type RouteObject, useLocation } from 'react-router-dom';

import viewManager from 'components/viewManager/viewManager';
import { AppType } from 'constants/appType';

import { PAGE_SHOWN_EVENT } from './pageShown';

export interface AsyncRoute {
    /** The URL path for this route. */
    path: string
    /**
     * The relative path to the page component in the routes directory.
     * Will fallback to using the `path` value if not specified.
     */
    page?: string
    /** The app that this page is part of. */
    type?: AppType
}

const importRoute = (page: string, type: AppType) => {
    switch (type) {
        case AppType.Dashboard:
            return import(/* webpackChunkName: "[request]" */ `../../apps/dashboard/routes/${page}`);
        case AppType.Modern:
            return import(/* webpackChunkName: "[request]" */ `../../apps/modern/routes/${page}`);
        case AppType.Legacy:
            return import(/* webpackChunkName: "[request]" */ `../../apps/legacy/routes/${page}`);
    }
};

/**
 * Wraps a React page so that any active legacy (ViewManager) view, such as the video player, is hidden
 * when the page is shown. The stock `Page` component does this itself, but pages that don't use it
 * (e.g. the Khylo home, library, details and music views) would otherwise leave the previous legacy
 * view, including the video player's control bar, visible on top of them.
 *
 * It also tells the page router the page is on screen. The router moves one page at a time and waits for each
 * page to say it has shown; only the old pages did, so after one move to a React page (signing in moves you to
 * Home or the dashboard) every later move, Sign out included, waited for good.
 */
export const withLegacyViewHidden = (PageComponent: ComponentType) => {
    const PageWithLegacyViewHidden = () => {
        const location = useLocation();

        // Before the first paint, so the previous screen never shows over this one
        useLayoutEffect(() => {
            viewManager.hideView();
        }, []);

        // Every time this page is shown, also when only its address changes (another title on the same page)
        useEffect(() => {
            document.dispatchEvent(new CustomEvent(PAGE_SHOWN_EVENT));
        }, [ location.key ]);

        return <PageComponent />;
    };
    PageWithLegacyViewHidden.displayName = `WithLegacyViewHidden(${PageComponent.displayName || PageComponent.name || 'Page'})`;
    return PageWithLegacyViewHidden;
};

export const toAsyncPageRoute = ({
    path,
    page,
    type = AppType.Legacy
}: AsyncRoute): RouteObject => {
    return {
        path,
        lazy: async () => {
            const {
                // If there is a default export, use it as the Component for compatibility
                default: DefaultComponent,
                Component: NamedComponent,
                ...route
            } = await importRoute(page ?? path, type);

            const Component = DefaultComponent ?? NamedComponent;

            return {
                ...route,
                Component: Component ? withLegacyViewHidden(Component) : undefined
            };
        }
    };
};
