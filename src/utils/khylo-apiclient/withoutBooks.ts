/**
 * Books and comics are for the phone and tablet apps only, so the web app never shows them (the owner's final rule).
 * Every request to the server goes through here, which keeps them out of every page: libraries, Home, search, lists.
 * Audiobooks stay. The dashboard is left alone: whoever runs the server still looks after its book libraries there.
 */
import type { BaseItemDto } from '@khylo/sdk/lib/generated-client/models/base-item-dto';
import type { AxiosInstance } from 'axios';
import type { ApiClient } from 'khylo-apiclient';

const READING_TYPES = [ 'Book', 'Comic' ];
const LEFT_ALONE = [ '/dashboard', '/wizard', '/configurationpage' ];

/** Lists where the server can leave types out itself, so counts and "the first 20" stay right */
const LISTS = /\/(?:Items|UserItems\/Resume|Items\/Resume|Search\/Hints)$/i;
const VIEWS = /\/(?:UserViews|Users\/[^/]+\/Views)$/i;

type AskForAudiobooks = (url: string) => Promise<unknown>;

const isLeftAlone = () => {
    const page = window.location.hash.replace(/^#!?/, '');
    return LEFT_ALONE.some(path => page.startsWith(path));
};

const splitUrl = (url: string): [ string, URLSearchParams ] => {
    const [ path, query = '' ] = url.split('?');
    return [ path, new URLSearchParams(query) ];
};

const isReading = (item: unknown) => {
    const type = (item as { Type?: unknown } | null)?.Type;
    return typeof type === 'string' && (READING_TYPES.includes(type) || type === 'ComicSeries');
};

/** Asks the server to leave books and comics out of a list. */
export const leaveOutOfRequest = (url: string): string => {
    const [ path, query ] = splitUrl(url);
    if (!LISTS.test(path)) return url;
    const key = [ ...query.keys() ].find(k => k.toLowerCase() === 'excludeitemtypes');
    const types = new Set((key ? query.getAll(key).join(',') : '').split(',').filter(Boolean));
    for (const type of READING_TYPES) types.add(type);
    if (key) query.delete(key);
    query.set('excludeItemTypes', [ ...types ].join(','));
    return `${path}?${query}`;
};

/** Takes out whatever the server sent anyway: rows like "Recently added" can't leave types out themselves. */
export function leaveOutOfAnswer<T>(data: T): T {
    if (Array.isArray(data)) return (data.some(isReading) ? data.filter(item => !isReading(item)) : data) as T;
    const list = data as { Items?: unknown[] | null; TotalRecordCount?: number } | null;
    if (!list || !Array.isArray(list.Items) || !list.Items.some(isReading)) return data;
    const items = list.Items.filter(item => !isReading(item));
    return {
        ...list,
        Items: items,
        TotalRecordCount: Math.max(items.length, (list.TotalRecordCount ?? 0) - (list.Items.length - items.length))
    } as T;
}

/** The bell's messages about new books and comics, in the server's own words: "New book: Dracula", "24 new books". */
export const isReadingNews = (title?: string | null) => /^(?:new (?:book|comic):|\d+ new (?:books|comics)$)/i.test(title ?? '');

const knownAudiobooks = new Map<string, boolean>();

/** A comics library is left out. So is a Books library, unless it holds audiobooks: then it shows only those. */
export async function leaveOutLibraries<T>(url: string, data: T, ask: AskForAudiobooks): Promise<T> {
    const list = data as { Items?: BaseItemDto[] } | null;
    if (!list || !Array.isArray(list.Items)) return data;
    const [ path, query ] = splitUrl(url);
    const base = path.replace(VIEWS, '');
    const userId = [ ...query ].find(([ key ]) => key.toLowerCase() === 'userid')?.[1] ?? (/\/Users\/([^/]+)\/Views$/i.exec(path))?.[1];

    const kept = await Promise.all(list.Items.map(async view => {
        const type = String(view.CollectionType ?? '').toLowerCase();
        if (type === 'comics') return false;
        if (type !== 'books' || !view.Id) return true;
        const params = new URLSearchParams({ parentId: view.Id, recursive: 'true', includeItemTypes: 'AudioBook', limit: '1' });
        if (userId) params.set('userId', userId);
        const key = `${userId}-${view.Id}`;
        try {
            const found = await ask(`${base}/Items?${params}`) as { Items?: unknown[] } | null;
            knownAudiobooks.set(key, Boolean(found?.Items?.length));
        } catch (err) {
            console.warn('[withoutBooks] could not look for audiobooks', err);
        }
        return knownAudiobooks.get(key) ?? false;
    }));
    const items = list.Items.filter((_, i) => kept[i]);
    return items.length === list.Items.length ? data : { ...list, Items: items, TotalRecordCount: items.length } as T;
}

const isViews = (url: string) => VIEWS.test(splitUrl(url)[0]);

/** For the requests the newer pages make. */
export const keepBooksOutOfAxios = (instance: AxiosInstance): AxiosInstance => {
    instance.interceptors.request.use(config => {
        if (config.url && (config.method ?? 'get').toLowerCase() === 'get' && !isLeftAlone()) config.url = leaveOutOfRequest(config.url);
        return config;
    });
    instance.interceptors.response.use(async response => {
        const { url: asked, method, headers } = response.config;
        if (!asked || (method ?? 'get').toLowerCase() !== 'get' || isLeftAlone()) return response;
        response.data = isViews(asked) ?
            await leaveOutLibraries(asked, response.data, async ask => (await instance.get(ask, { headers })).data) :
            leaveOutOfAnswer(response.data);
        return response;
    });
    return instance;
};

interface LegacyRequest { url: string; type?: string; dataType?: string }
type LegacyFetch = (request: LegacyRequest, includeAuthorization?: boolean) => Promise<unknown>;

/** For the requests the older pages make. */
export const keepBooksOutOfApiClient = (apiClient: ApiClient) => {
    const client = apiClient as unknown as { fetch: LegacyFetch; hasBooksKeptOut?: boolean };
    if (client.hasBooksKeptOut) return;
    client.hasBooksKeptOut = true;
    const send = client.fetch.bind(client);
    client.fetch = async (options, includeAuthorization) => {
        if (!options || (options.type ?? 'GET').toUpperCase() !== 'GET' || options.dataType !== 'json' || isLeftAlone()) {
            return send(options, includeAuthorization);
        }
        const url = leaveOutOfRequest(options.url);
        const data = await send({ ...options, url }, includeAuthorization);
        return isViews(url) ?
            leaveOutLibraries(url, data, ask => send({ ...options, url: ask }, includeAuthorization)) :
            leaveOutOfAnswer(data);
    };
};
