import { queryOptions, useQuery } from '@tanstack/react-query';
import type { Api } from '@khylo/sdk';
import type { PluginApiGetPackageInfoRequest } from '@khylo/sdk/lib/generated-client/api/plugin-api';
import { getPluginApi } from '@khylo/sdk/lib/utils/api/plugin-api';
import { isAxiosError, type AxiosRequestConfig } from 'axios';

import { useApi } from 'hooks/useApi';

import { QueryKey } from './queryKey';
import { queryClient } from 'utils/query/queryClient';
import { getPackagesQuery } from './usePackages';

const fetchPackageInfo = async (
    api: Api,
    params: PluginApiGetPackageInfoRequest,
    options?: AxiosRequestConfig
) => {
    if (params.assemblyGuid) {
        const packages = await queryClient.fetchQuery(getPackagesQuery(api));
        const pkg = packages.find(v => v.guid === params.assemblyGuid);

        if (pkg) {
            return pkg;
        }
    }

    try {
        const response = await getPluginApi(api)
            .getPackageInfo(params, options);
        return response.data;
    } catch (err) {
        // "Not found" means no catalog lists this plugin, which is normal: Khylo's own plugins are built into the
        // server and are in no catalog. Only a catalog that can't be reached is an error worth showing.
        if (isAxiosError(err) && err.response?.status === 404) {
            return null;
        }
        throw err;
    }
};

const getPackageInfoQuery = (
    api: Api | undefined,
    params?: PluginApiGetPackageInfoRequest
) => queryOptions({
    // Don't retry since requests for plugins not available in repos fail
    retry: false,
    queryKey: [ QueryKey.Packages, params?.name, params?.assemblyGuid ],
    queryFn: ({ signal }) => fetchPackageInfo(api!, params!, { signal }),
    enabled: !!params && !!api && !!params.name
});

export const usePackageInfo = (
    params?: PluginApiGetPackageInfoRequest
) => {
    const { api } = useApi();
    return useQuery(getPackageInfoQuery(api, params));
};
