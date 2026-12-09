import type { BaseItemDto } from '@khylo/sdk/lib/generated-client/models/base-item-dto';

import actionSheet from 'components/actionSheet/actionSheet';

interface LegacyApiClient {
    getUrl: (path: string) => string;
    getJSON: (url: string) => Promise<BaseItemDto[]>;
    serverId: () => string;
}

interface Player {
    play: (options: { ids: string[]; serverId: string }) => Promise<unknown>;
}

/**
 * The TV service has no connection left for another channel. Everyone on the same channel shares one, so offer the
 * channels that are on: joining one always works, and nobody is cut off.
 */
export async function offerChannelsOn(player: Player, apiClient: LegacyApiClient, onNothing: () => void): Promise<void> {
    let channels: BaseItemDto[] = [];
    try {
        channels = await apiClient.getJSON(apiClient.getUrl('LiveTv/OnNow'));
    } catch {
        // An older server
    }
    if (!channels.length) {
        onNothing();
        return;
    }

    try {
        const id = await actionSheet.show({
            title: 'Your TV service is busy with other channels',
            text: 'Join one that\'s on:',
            items: channels.map(c => ({ id: c.Id ?? '', name: [ c.Name, c.CurrentProgram?.Name ].filter(Boolean).join(' · ') }))
        });
        if (id) await player.play({ ids: [String(id)], serverId: apiClient.serverId() });
    } catch {
        // Closed without choosing
    }
}
