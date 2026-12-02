/** A TV service already saved on the server (from the livetv configuration). */
export interface SavedTuner {
    Id?: string | null;
    Type?: string | null;
    Url?: string | null;
    FriendlyName?: string | null;
    IncludedGroups?: string[] | null;
    IncludedChannels?: string[] | null;
}

/** A program guide already saved on the server. */
export interface SavedGuide {
    Id?: string | null;
    Type?: string | null;
    Path?: string | null;
}

export interface LiveTvConfig {
    TunerHosts?: SavedTuner[] | null;
    ListingProviders?: SavedGuide[] | null;
}

/**
 * Where a playlist or guide comes from, safe to show: only the web address's host. IPTV links carry the
 * subscriber's user name and password in them, so the full address is never shown. Null for a file on the server.
 */
export function sourceHost(address?: string | null): string | null {
    if (!address) return null;
    try {
        const url = new URL(address);
        if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
        return url.hostname || null;
    } catch {
        return null;
    }
}

const plural = (count: number, one: string, many: string) => `${count.toLocaleString()} ${count === 1 ? one : many}`;

/** One line for a saved TV service, for the Live TV setup step. */
export function describeTuner(tuner: SavedTuner): string {
    if (tuner.Type === 'm3u') {
        const host = sourceHost(tuner.Url);
        const from = host ? `IPTV playlist from ${host}` : 'IPTV playlist file';
        const groups = tuner.IncludedGroups?.length ?? 0;
        const channels = tuner.IncludedChannels?.length ?? 0;
        const picked = [
            groups ? plural(groups, 'group', 'groups') : '',
            channels ? plural(channels, 'channel', 'channels') : ''
        ].filter(Boolean).join(' and ');
        return picked ? `${from} · ${picked} picked` : from;
    }
    if (tuner.Type === 'hdhomerun') return tuner.FriendlyName || 'HDHomeRun tuner';
    return tuner.FriendlyName || 'TV tuner';
}

/** One line for a saved program guide. */
export function describeGuide(guide: SavedGuide): string {
    if (guide.Type === 'schedulesdirect') return 'Program guide from Schedules Direct';
    const host = sourceHost(guide.Path);
    return host ? `Program guide from ${host}` : 'Program guide file';
}
