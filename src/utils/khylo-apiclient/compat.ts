// The one place that names the API library's own client class (its name is the library's, not ours)
import { type Api, Jellyfin as SdkClient, type JellyfinParameters as SdkParameters } from '@khylo/sdk';
import axios from 'axios';
import type { ApiClient } from 'khylo-apiclient';

import { getLanguages } from 'lib/globalize';
import { safeDecodeURIComponent } from 'utils/url';

import { keepBooksOutOfApiClient, keepBooksOutOfAxios } from './withoutBooks';

const getParameters = (apiClient: ApiClient): SdkParameters => ({
    // The SDK encodes these values when creating the authorization header,
    // so we need to decode them here to avoid double encoding.
    clientInfo: {
        name: safeDecodeURIComponent(apiClient.appName()),
        version: safeDecodeURIComponent(apiClient.appVersion())
    },
    deviceInfo: {
        name: safeDecodeURIComponent(apiClient.deviceName()),
        id: safeDecodeURIComponent(apiClient.deviceId()),
        languages: getLanguages()
    }
});

/**
 * Returns an SDK Api instance using the same parameters as the provided ApiClient.
 * @param {ApiClient} apiClient The (legacy) ApiClient.
 * @returns {Api} An equivalent SDK Api instance.
 */
export const toApi = (apiClient: ApiClient): Api => {
    keepBooksOutOfApiClient(apiClient);
    return (new SdkClient(getParameters(apiClient)))
        .createApi(
            apiClient.serverAddress(),
            apiClient.accessToken(),
            keepBooksOutOfAxios(axios.create())
        );
};

/**
 * Updates the SDK Api instance of the provided ApiClient with the same parameters as the ApiClient.
 * @param {ApiClient} apiClient The (legacy) ApiClient.
 */
export const updateApiClientSdk = (apiClient: ApiClient) => {
    const { clientInfo, deviceInfo } = getParameters(apiClient);
    apiClient._sdk?.update({
        basePath: apiClient.serverAddress(),
        accessToken: apiClient.accessToken(),
        clientInfo,
        deviceInfo
    });
};
