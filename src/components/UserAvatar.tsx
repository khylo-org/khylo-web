import React, { type FC } from 'react';
import type { UserDto } from '@khylo/sdk/lib/generated-client/models/user-dto';
import Avatar, { type AvatarProps } from '@mui/material/Avatar';
import type {} from '@mui/material/themeCssVarsAugmentation';

import { useApi } from 'hooks/useApi';
import { profileColor } from 'components/khylo/profiles/profileColor';

interface UserAvatarProps extends AvatarProps {
    user?: UserDto,
    size?: number
}

const UserAvatar: FC<UserAvatarProps> = ({
    user,
    size
}) => {
    const { api } = useApi();

    return user ? (
        <Avatar
            alt={user.Name ?? undefined}
            src={
                api && user.Id && user.PrimaryImageTag ?
                    `${api.basePath}/Users/${user.Id}/Images/Primary?tag=${user.PrimaryImageTag}` :
                    undefined
            }
            sx={(theme) => ({
                bgcolor: api && user.Id && user.PrimaryImageTag ?
                    theme.vars.palette.background.paper :
                    profileColor(user.Id ?? ''),
                color: '#fff',
                fontWeight: 600,
                fontSize: size ? Math.round(size * 0.42) : undefined,
                width: size,
                height: size
            })}
        />
    ) : null;
};

export default UserAvatar;
