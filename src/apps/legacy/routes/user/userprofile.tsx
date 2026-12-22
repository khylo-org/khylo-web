import React, {
    type FunctionComponent,
    useState,
    useRef,
    useMemo,
    useEffect
} from 'react';
import { useSearchParams } from 'react-router-dom';
import type { UserDto } from '@khylo/sdk/lib/generated-client';
import { ImageType } from '@khylo/sdk/lib/generated-client/models/image-type';

import Dashboard from '../../../../utils/dashboard';
import globalize from '../../../../lib/globalize';
import { appHost } from '../../../../components/apphost';
import confirm from '../../../../components/confirm/confirm';
import toast from '../../../../components/toast/toast';
import { useUser } from 'hooks/api/useUser';
import loading from 'components/loading/loading';
import { queryClient } from 'utils/query/queryClient';
import Loading from 'components/loading/LoadingComponent';
import { profileColor } from 'components/khylo/profiles/profileColor';
import { SettingsCard, SettingsPage } from 'components/khylo/settings/KhyloSettings';
import { KhyloField } from 'components/khylo/signin/KhyloAuthPage';
import { KhyloButton } from 'components/khylo/ui/KhyloButton';

const UserProfile: FunctionComponent = () => {
    const [ searchParams ] = useSearchParams();
    const userId = searchParams.get('userId') || undefined;
    const { data: user, isPending: isUserPending } = useUser({ userId });

    const [ loggedInUser, setLoggedInUser ] = useState<UserDto | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    // Password Form State
    const [ currentPassword, setCurrentPassword ] = useState('');
    const [ newPassword, setNewPassword ] = useState('');
    const [ confirmPassword, setConfirmPassword ] = useState('');
    const [ isSavingPassword, setIsSavingPassword ] = useState(false);

    useEffect(() => {
        Dashboard.getCurrentUser().then((current) => {
            setLoggedInUser(current);
        }).catch((err) => {
            console.error('[userprofile] failed to get current user', err);
        });
    }, []);

    const isAdmin = Boolean(user?.Policy?.IsAdministrator);
    const canEdit = Boolean(
        loggedInUser?.Policy?.IsAdministrator || user?.Policy?.EnableUserPreferenceAccess
    );

    const userImageUrl = useMemo(() => {
        if (!user?.Id || !user?.PrimaryImageTag) return null;
        return window.ApiClient.getUserImageUrl(user.Id, {
            tag: user.PrimaryImageTag,
            type: 'Primary'
        });
    }, [user?.Id, user?.PrimaryImageTag]);

    const handleUploadClick = () => {
        fileInputRef.current?.click();
    };

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || !user?.Id) return;

        if (!/image.*/.exec(file.type)) {
            toast(globalize.translate('FileReadError'));
            return;
        }

        loading.show();
        window.ApiClient.uploadUserImage(user.Id, ImageType.Primary, file)
            .then(() => {
                loading.hide();
                toast('Profile photo updated');
                void queryClient.invalidateQueries({ queryKey: ['User'] });
            })
            .catch((err) => {
                loading.hide();
                console.error('[userprofile] failed to upload image', err);
                toast(globalize.translate('FileReadError'));
            });
    };

    const handleDeleteImage = () => {
        if (!user?.Id) return;
        const userId = user.Id;

        confirm(
            globalize.translate('DeleteImageConfirmation') || 'Are you sure you want to delete this image?',
            globalize.translate('DeleteImage') || 'Delete Image'
        ).then(() => {
            loading.show();
            window.ApiClient.deleteUserImage(userId, ImageType.Primary)
                .then(() => {
                    loading.hide();
                    toast('Profile photo removed');
                    void queryClient.invalidateQueries({ queryKey: ['User'] });
                })
                .catch((err) => {
                    loading.hide();
                    console.error('[userprofile] failed to delete image', err);
                });
        }).catch(() => {
            // Cancelled
        });
    };

    const handlePasswordSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!user?.Id) return;

        if (newPassword !== confirmPassword) {
            toast(globalize.translate('PasswordMatchError'));
            return;
        }

        if (newPassword === '' && isAdmin) {
            toast(globalize.translate('PasswordMissingSaveError'));
            return;
        }

        setIsSavingPassword(true);
        loading.show();

        window.ApiClient.updateUserPassword(user.Id, currentPassword, newPassword)
            .then(() => {
                loading.hide();
                setIsSavingPassword(false);
                toast(globalize.translate('PasswordSaved'));
                setCurrentPassword('');
                setNewPassword('');
                setConfirmPassword('');
                void queryClient.invalidateQueries({ queryKey: ['User'] });
            })
            .catch(() => {
                loading.hide();
                setIsSavingPassword(false);
                Dashboard.alert({
                    title: globalize.translate('HeaderLoginFailure'),
                    message: globalize.translate('MessageInvalidUser')
                });
            });
    };

    const handleResetPassword = () => {
        if (!user?.Id) return;
        const userId = user.Id;

        confirm(
            globalize.translate('PasswordResetConfirmation') || 'Are you sure you want to reset your password?',
            globalize.translate('ResetPassword') || 'Reset Password'
        ).then(() => {
            loading.show();
            window.ApiClient.resetUserPassword(userId)
                .then(() => {
                    loading.hide();
                    Dashboard.alert({
                        message: globalize.translate('PasswordResetComplete'),
                        title: globalize.translate('ResetPassword')
                    });
                    void queryClient.invalidateQueries({ queryKey: ['User'] });
                })
                .catch((err) => {
                    loading.hide();
                    console.error('[userprofile] failed to reset user password', err);
                });
        }).catch(() => {
            // Cancelled
        });
    };

    if (isUserPending || !user) {
        return <Loading />;
    }

    const canChangePhoto = canEdit && appHost.supports('fileinput');

    return (
        <SettingsPage id='userProfilePage' title='Photo and password'>
            <SettingsCard
                lead={
                    <span
                        className='khylo-set__face khylo-set__face--large'
                        style={userImageUrl ? { backgroundImage: `url("${userImageUrl}")` } : { backgroundColor: profileColor(user.Id ?? '') }}
                        aria-hidden='true'
                    >
                        {!userImageUrl && (user.Name ?? '').charAt(0).toUpperCase()}
                    </span>
                }
                title={user.Name}
                detail={isAdmin ? 'Administrator' : 'This photo shows on “Who’s watching?” and in the sidebar.'}
            >
                {canChangePhoto && <KhyloButton onClick={handleUploadClick}>{userImageUrl ? 'Change photo' : 'Add a photo'}</KhyloButton>}
                {canEdit && userImageUrl && <KhyloButton onClick={handleDeleteImage}>Remove photo</KhyloButton>}
                <input ref={fileInputRef} type='file' accept='image/*' hidden onChange={handleFileChange} />
            </SettingsCard>

            <h2 className='khylo-settings-page__heading'>{globalize.translate('LabelPassword')}</h2>
            <div className='khylo-set khylo-set--tall'>
                <form className='khylo-settings-page__form' onSubmit={handlePasswordSubmit}>
                    {user.HasConfiguredPassword && (
                        <KhyloField type='password' label='Current password' autoComplete='current-password' value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} />
                    )}
                    <KhyloField type='password' label='New password' autoComplete='new-password' value={newPassword} onChange={e => setNewPassword(e.target.value)} />
                    <KhyloField type='password' label='New password again' autoComplete='new-password' value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} />
                    <KhyloButton variant='primary' type='submit' disabled={isSavingPassword}>{isSavingPassword ? 'Saving…' : 'Change password'}</KhyloButton>
                    {user.HasConfiguredPassword && !isAdmin && (
                        <KhyloButton variant='ghost' onClick={handleResetPassword}>{globalize.translate('ResetPassword')}</KhyloButton>
                    )}
                </form>
            </div>
        </SettingsPage>
    );
};

export default UserProfile;
