import { useCallback, useSyncExternalStore } from 'react';

import type { BaseItemDto } from '@khylo/sdk/lib/generated-client/models/base-item-dto';
import { getUserDataApi } from '@khylo/sdk/lib/utils/api/user-data-api';

import { useApi } from 'hooks/useApi';

export interface Favorites {
    isFavorite: (item: BaseItemDto) => boolean;
    toggle: (item: BaseItemDto) => Promise<void>;
}

// Hearts changed in this tab, shared by every screen: a heart lit in a menu, a row, the player bar or Now Playing shows
// lit everywhere at once, before the lists come back from the server
let overrides: Record<string, boolean> = {};
const listeners = new Set<() => void>();

const setOverride = (id: string, value: boolean) => {
    overrides = { ...overrides, [id]: value };
    listeners.forEach(listener => {
        listener();
    });
};

const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
};

const getSnapshot = () => overrides;

/** Hearts for songs, albums, artists and playlists: the change shows at once and is put back if the server refuses it. */
export function useFavorites(): Favorites {
    const { api, user } = useApi();
    const userId = user?.Id;
    const current = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

    const isFavorite = useCallback((item: BaseItemDto) => {
        const id = item.Id;
        if (id && id in current) return current[id];
        return Boolean(item.UserData?.IsFavorite);
    }, [ current ]);

    const toggle = useCallback(async (item: BaseItemDto) => {
        const id = item.Id;
        if (!api || !userId || !id) return;
        const now = id in overrides ? overrides[id] : Boolean(item.UserData?.IsFavorite);
        setOverride(id, !now);
        try {
            if (now) await getUserDataApi(api).unmarkFavoriteItem({ userId, itemId: id });
            else await getUserDataApi(api).markFavoriteItem({ userId, itemId: id });
        } catch {
            setOverride(id, now);
        }
    }, [ api, userId ]);

    return { isFavorite, toggle };
}
