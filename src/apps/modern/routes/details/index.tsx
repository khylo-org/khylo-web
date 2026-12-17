import React, { type FC } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';

import type { BaseItemDto } from '@khylo/sdk/lib/generated-client/models/base-item-dto';
import { BaseItemKind } from '@khylo/sdk/lib/generated-client/models/base-item-kind';
import { MediaType } from '@khylo/sdk/lib/generated-client/models/media-type';
import { getLibraryApi } from '@khylo/sdk/lib/utils/api/library-api';

import { KhyloDetailsView } from 'components/khylo/details/KhyloDetailsView';
import { KmxArtistPage } from 'components/khylo/music/KmxArtistPage';
import { KmxCollectionPage } from 'components/khylo/music/KmxCollectionPage';
import { useApi } from 'hooks/useApi';

/** Albums, artists and audio playlists get the music pages; everything else (films, shows, books, songs...) keeps the details page. */
const isMusicCollection = (item?: BaseItemDto | null): boolean => Boolean(item) && (
    item!.Type === BaseItemKind.MusicAlbum || (item!.Type === BaseItemKind.Playlist && item!.MediaType === MediaType.Audio)
);

const DetailsPage: FC = () => {
    const [ searchParams ] = useSearchParams();
    const itemId = searchParams.get('id') || searchParams.get('itemId') || '';
    const { api, user } = useApi();
    const userId = user?.Id;

    // The same request and key the details page makes, so the item is fetched once
    const { data: item } = useQuery({
        queryKey: [ 'KhyloItemDetails', itemId, userId ],
        queryFn: async () => {
            if (!api || !itemId) return null;
            return (await getLibraryApi(api).getItem({ userId: userId || undefined, itemId })).data as BaseItemDto;
        },
        enabled: Boolean(api && itemId)
    });

    if (item?.Type === BaseItemKind.MusicArtist && item.Id) {
        return <KmxArtistPage artistId={item.Id} />;
    }
    if (isMusicCollection(item) && item) {
        return <KmxCollectionPage key={item.Id} item={item} />;
    }
    return <KhyloDetailsView />;
};

export default DetailsPage;
