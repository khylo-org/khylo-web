import { useQuery } from '@tanstack/react-query';

import { useApi } from './useApi';

interface HomeProfilesAnswer {
    IsHeadOfHousehold?: boolean;
    CanAddDevices?: boolean;
}

export interface HouseholdRole {
    /** Signs out and changes server: the head of the household, and every administrator account. */
    isHead: boolean;
    /** Approving codes and signing in another device: everyone but a kids profile. */
    canAddDevices: boolean;
}

/**
 * What the signed-in profile may do with devices (Docs/SIGN_IN.md). The server says. An older server doesn't, and then
 * only a kids profile (limited by rating) is left out. An administrator can always sign out, whatever the server says, so a
 * device signed in as the admin account is never left without a way out.
 */
export const useHeadOfHousehold = (): HouseholdRole => {
    const { api, user } = useApi();
    const { data } = useQuery({
        queryKey: [ 'KhyloHouseholdRole', user?.Id ],
        queryFn: async ({ signal }) => {
            const response = await api!.axiosInstance.get<HomeProfilesAnswer>(
                `${api!.basePath}/Khylo/HomeProfiles`,
                { signal, headers: { Authorization: api!.authorizationHeader } }
            );
            return response.data;
        },
        enabled: !!api && !!user?.Id,
        staleTime: 60_000
    });

    const grownUp = user?.Policy?.MaxParentalRating == null;
    const isAdmin = Boolean(user?.Policy?.IsAdministrator);
    return {
        isHead: isAdmin || (data?.IsHeadOfHousehold ?? grownUp),
        canAddDevices: data?.CanAddDevices ?? grownUp
    };
};
