import React, { useEffect, type FC } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';

import { openSearch } from 'components/khylo/shell/shellDialogs';

/** Search is a window over every page now: an old link to the search page opens it over Home. */
const Search: FC = () => {
    const [ params ] = useSearchParams();
    const query = params.get('query') ?? '';

    useEffect(() => {
        // Not cancelled when this page goes: it goes at once, as Home takes its place, and search belongs to the frame around both
        window.setTimeout(() => openSearch(query), 0);
    }, [ query ]);

    return <Navigate to='/home' replace />;
};

export default Search;
