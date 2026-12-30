// The one place that names the API library's own client class (its name is the library's, not ours)
import { type Api, Jellyfin as SdkClient, type JellyfinParameters as SdkParameters } from '@khylo/sdk';
import axios from 'axios';
import type { ApiClient } from 'khylo-apiclient';

import { getLanguages } from 'lib/globalize';
import { safeDecodeURIComponent } from 'utils/url';

import { keepBooksOutOfApiClient, keepBooksOutOfAxios } from './withoutBooks';

// The SDK's client, passed on under the one name the rest of the code uses
export { SdkClient };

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
    const sdk = apiClient._sdk;
    if (!sdk) return;
    const { clientInfo, deviceInfo } = getParameters(apiClient);
    const basePath = apiClient.serverAddress();
    const accessToken = apiClient.accessToken() || '';

    if (accessToken) {
        sdk.update({ basePath, accessToken, clientInfo, deviceInfo });
        return;
    }

    // Nobody is signed in. The SDK opens its live connection again whenever it is handed an address, token or not, and
    // the server turns every try down while the SDK keeps trying, so the address goes on its own and only if it changed.
    // The empty token after it closes the connection until the next sign-in: it must be '', because null leaves it open.
    if (basePath && basePath !== sdk.basePath) sdk.update({ basePath });
    sdk.update({ accessToken: '', clientInfo, deviceInfo });
};
