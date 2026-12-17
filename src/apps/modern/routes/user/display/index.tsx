import React, { FC, useCallback } from 'react';

import { useDisplaySettingForm } from 'apps/modern/features/preferences/hooks/useDisplaySettingForm';
import { DATE_LOCALE_OPTIONS, LANGUAGE_OPTIONS } from 'apps/modern/features/preferences/constants/locales';
import { useScreensavers } from 'apps/modern/features/preferences/hooks/useScreensavers';
import { useThemes } from 'hooks/useThemes';
import { LayoutMode } from 'constants/layoutMode';
import { appHost } from 'components/apphost';
import { AppFeature } from 'constants/appFeature';
import LoadingComponent from 'components/loading/LoadingComponent';
import globalize from 'lib/globalize';
import { KhyloButton } from 'components/khylo/ui/KhyloButton';
import { SettingsPage } from 'components/khylo/settings/KhyloSettings';

export default function UserDisplayPreferences() {
    const {
        loading,
        submitChanges,
        updateField,
        values
    } = useDisplaySettingForm();

    const { screensavers } = useScreensavers();
    const { themes } = useThemes();

    const handleSubmitForm = useCallback((e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        void submitChanges();
    }, [submitChanges]);

    if (loading || !values) {
        return <LoadingComponent />;
    }

    return (
        <SettingsPage id='displayPreferencesPage' title={globalize.translate('Display')}>
            <form onSubmit={handleSubmitForm}>
                {/* Group 1: Localization & Language */}
                <section>
                    <h2 className='khylo-settings-page__heading'>{globalize.translate('Localization')}</h2>
                    <div>
                        {appHost.supports(AppFeature.DisplayLanguage) && (
                            <div className='khylo-set'>
                                <div className='khylo-set__words'>
                                    <strong>{globalize.translate('LabelDisplayLanguage')}</strong>
                                    <span>
                                        {globalize.translate('LabelDisplayLanguageHelp')}
                                    </span>
                                </div>
                                <div className='khylo-set__control'>
                                    <select
                                        aria-label={globalize.translate('LabelDisplayLanguage')}
                                        className='khylo-set-select'
                                        value={values.language || ''}
                                        onChange={(e) => updateField({ name: 'language', value: e.target.value })}
                                    >
                                        {LANGUAGE_OPTIONS.map(({ value, label }) => (
                                            <option key={value} value={value}>{label}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>
                        )}

                        <div className='khylo-set'>
                            <div className='khylo-set__words'>
                                <strong>{globalize.translate('LabelDateTimeLocale')}</strong>
                                <span>{globalize.translate('DateTimeLocaleHelp')}</span>
                            </div>
                            <div className='khylo-set__control'>
                                <select
                                    aria-label={globalize.translate('LabelDateTimeLocale')}
                                    className='khylo-set-select'
                                    value={values.dateTimeLocale || ''}
                                    onChange={(e) => updateField({ name: 'dateTimeLocale', value: e.target.value })}
                                >
                                    {DATE_LOCALE_OPTIONS.map(({ value, label }) => (
                                        <option key={value} value={value}>{label}</option>
                                    ))}
                                </select>
                            </div>
                        </div>
                    </div>
                </section>

                {/* Group 2: Appearance & Layout */}
                <section>
                    <h2 className='khylo-settings-page__heading'>How it looks</h2>
                    <div>
                        {appHost.supports(AppFeature.DisplayMode) && (
                            <div className='khylo-set'>
                                <div className='khylo-set__words'>
                                    <strong>{globalize.translate('LabelDisplayMode')}</strong>
                                    <span>{globalize.translate('DisplayModeHelp')}</span>
                                </div>
                                <div className='khylo-set__control'>
                                    <select
                                        aria-label={globalize.translate('LabelDisplayMode')}
                                        className='khylo-set-select'
                                        value={values.layout || LayoutMode.Auto}
                                        onChange={(e) => updateField({ name: 'layout', value: e.target.value })}
                                    >
                                        <option value={LayoutMode.Auto}>{globalize.translate('Auto')}</option>
                                        <option value={LayoutMode.DesktopLegacy}>{globalize.translate('Desktop')}</option>
                                        <option value={LayoutMode.MobileLegacy}>{globalize.translate('Mobile')}</option>
                                        <option value={LayoutMode.Tv}>{globalize.translate('TV')}</option>
                                    </select>
                                </div>
                            </div>
                        )}

                        {themes.length > 0 && (
                            <div className='khylo-set'>
                                <div className='khylo-set__words'>
                                    <strong>{globalize.translate('LabelTheme')}</strong>
                                    <span>The colors Khylo uses.</span>
                                </div>
                                <div className='khylo-set__control'>
                                    <select
                                        aria-label={globalize.translate('LabelTheme')}
                                        className='khylo-set-select'
                                        value={values.theme || ''}
                                        onChange={(e) => updateField({ name: 'theme', value: e.target.value })}
                                    >
                                        {themes.map(({ id, name }) => (
                                            <option key={id} value={id}>{name}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>
                        )}

                        {screensavers.length > 0 && appHost.supports(AppFeature.Screensaver) && (
                            <div className='khylo-set'>
                                <div className='khylo-set__words'>
                                    <strong>{globalize.translate('LabelScreensaver')}</strong>
                                    <span>{globalize.translate('ScreensaverHelp')}</span>
                                </div>
                                <div className='khylo-set__control'>
                                    <select
                                        aria-label={globalize.translate('LabelScreensaver')}
                                        className='khylo-set-select'
                                        value={values.screensaver || 'none'}
                                        onChange={(e) => updateField({ name: 'screensaver', value: e.target.value })}
                                    >
                                        {screensavers.map(({ id, name }) => (
                                            <option key={id} value={id}>{name}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>
                        )}

                        <div className='khylo-set'>
                            <div className='khylo-set__words'>
                                <strong>{globalize.translate('DisableCustomCss')}</strong>
                                <span>{globalize.translate('LabelDisableCustomCss')}</span>
                            </div>
                            <div className='khylo-set__control'>
                                <label className='khylo-set-switch'>
                                    <input
                                        aria-label={globalize.translate('DisableCustomCss')}
                                        type='checkbox'
                                        checked={Boolean(values.disableCustomCss)}
                                        onChange={(e) => updateField({ name: 'disableCustomCss', value: e.target.checked })}
                                    />
                                    <span />
                                </label>
                            </div>
                        </div>
                    </div>
                </section>

                {/* Group 3: Library Details & Behavior */}
                <section>
                    <h2 className='khylo-settings-page__heading'>{globalize.translate('HeaderLibraries')}</h2>
                    <div>
                        <div className='khylo-set'>
                            <div className='khylo-set__words'>
                                <strong>{globalize.translate('LabelLibraryPageSize')}</strong>
                                <span>{globalize.translate('LabelLibraryPageSizeHelp')}</span>
                            </div>
                            <div className='khylo-set__control'>
                                <input
                                    aria-label={globalize.translate('LabelLibraryPageSize')}
                                    type='number'
                                    className='khylo-set-number'
                                    min={0}
                                    max={1000}
                                    value={values.libraryPageSize ?? 50}
                                    onChange={(e) => updateField({ name: 'libraryPageSize', value: e.target.value as any })}
                                />
                            </div>
                        </div>

                        <div className='khylo-set'>
                            <div className='khylo-set__words'>
                                <strong>{globalize.translate('Backdrops')}</strong>
                                <span>{globalize.translate('EnableBackdropsHelp')}</span>
                            </div>
                            <div className='khylo-set__control'>
                                <label className='khylo-set-switch'>
                                    <input
                                        aria-label={globalize.translate('Backdrops')}
                                        type='checkbox'
                                        checked={Boolean(values.enableLibraryBackdrops)}
                                        onChange={(e) => updateField({ name: 'enableLibraryBackdrops', value: e.target.checked })}
                                    />
                                    <span />
                                </label>
                            </div>
                        </div>

                        <div className='khylo-set'>
                            <div className='khylo-set__words'>
                                <strong>{globalize.translate('ThemeSongs')}</strong>
                                <span>{globalize.translate('EnableThemeSongsHelp')}</span>
                            </div>
                            <div className='khylo-set__control'>
                                <label className='khylo-set-switch'>
                                    <input
                                        aria-label={globalize.translate('ThemeSongs')}
                                        type='checkbox'
                                        checked={Boolean(values.enableLibraryThemeSongs)}
                                        onChange={(e) => updateField({ name: 'enableLibraryThemeSongs', value: e.target.checked })}
                                    />
                                    <span />
                                </label>
                            </div>
                        </div>

                        <div className='khylo-set'>
                            <div className='khylo-set__words'>
                                <strong>{globalize.translate('ThemeVideos')}</strong>
                                <span>{globalize.translate('EnableThemeVideosHelp')}</span>
                            </div>
                            <div className='khylo-set__control'>
                                <label className='khylo-set-switch'>
                                    <input
                                        aria-label={globalize.translate('ThemeVideos')}
                                        type='checkbox'
                                        checked={Boolean(values.enableLibraryThemeVideos)}
                                        onChange={(e) => updateField({ name: 'enableLibraryThemeVideos', value: e.target.checked })}
                                    />
                                    <span />
                                </label>
                            </div>
                        </div>

                        <div className='khylo-set'>
                            <div className='khylo-set__words'>
                                <strong>{globalize.translate('DisplayMissingEpisodesWithinSeasons')}</strong>
                                <span>{globalize.translate('DisplayMissingEpisodesHelp')}</span>
                            </div>
                            <div className='khylo-set__control'>
                                <label className='khylo-set-switch'>
                                    <input
                                        aria-label={globalize.translate('DisplayMissingEpisodesWithinSeasons')}
                                        type='checkbox'
                                        checked={Boolean(values.displayMissingEpisodes)}
                                        onChange={(e) => updateField({ name: 'displayMissingEpisodes', value: e.target.checked })}
                                    />
                                    <span />
                                </label>
                            </div>
                        </div>
                    </div>
                </section>

                {/* Group 4: Next Up & Episode Flow */}
                <section>
                    <h2 className='khylo-settings-page__heading'>{globalize.translate('NextUp')}</h2>
                    <div>
                        <div className='khylo-set'>
                            <div className='khylo-set__words'>
                                <strong>{globalize.translate('LabelMaxDaysForNextUp')}</strong>
                                <span>{globalize.translate('LabelMaxDaysForNextUpHelp')}</span>
                            </div>
                            <div className='khylo-set__control'>
                                <input
                                    aria-label={globalize.translate('LabelMaxDaysForNextUp')}
                                    type='number'
                                    className='khylo-set-number'
                                    min={0}
                                    max={1000}
                                    value={values.maxDaysForNextUp ?? 100}
                                    onChange={(e) => updateField({ name: 'maxDaysForNextUp', value: e.target.value as any })}
                                />
                            </div>
                        </div>

                        <div className='khylo-set'>
                            <div className='khylo-set__words'>
                                <strong>{globalize.translate('EnableRewatchingNextUp')}</strong>
                                <span>{globalize.translate('EnableRewatchingNextUpHelp')}</span>
                            </div>
                            <div className='khylo-set__control'>
                                <label className='khylo-set-switch'>
                                    <input
                                        aria-label={globalize.translate('EnableRewatchingNextUp')}
                                        type='checkbox'
                                        checked={Boolean(values.enableRewatchingInNextUp)}
                                        onChange={(e) => updateField({ name: 'enableRewatchingInNextUp', value: e.target.checked })}
                                    />
                                    <span />
                                </label>
                            </div>
                        </div>

                        <div className='khylo-set'>
                            <div className='khylo-set__words'>
                                <strong>{globalize.translate('EnableEpisodeImagesNextUp')}</strong>
                                <span>{globalize.translate('EnableEpisodeImagesNextUpHelp')}</span>
                            </div>
                            <div className='khylo-set__control'>
                                <label className='khylo-set-switch'>
                                    <input
                                        aria-label={globalize.translate('EnableEpisodeImagesNextUp')}
                                        type='checkbox'
                                        checked={Boolean(values.episodeImagesInNextUp)}
                                        onChange={(e) => updateField({ name: 'episodeImagesInNextUp', value: e.target.checked })}
                                    />
                                    <span />
                                </label>
                            </div>
                        </div>
                    </div>
                </section>

                {/* Group 5: Item Detail Presentation */}
                <section>
                    <h2 className='khylo-settings-page__heading'>{globalize.translate('ItemDetails')}</h2>
                    <div>
                        <div className='khylo-set'>
                            <div className='khylo-set__words'>
                                <strong>{globalize.translate('EnableDetailsBanner')}</strong>
                                <span>{globalize.translate('EnableDetailsBannerHelp')}</span>
                            </div>
                            <div className='khylo-set__control'>
                                <label className='khylo-set-switch'>
                                    <input
                                        aria-label={globalize.translate('EnableDetailsBanner')}
                                        type='checkbox'
                                        checked={Boolean(values.enableItemDetailsBanner)}
                                        onChange={(e) => updateField({ name: 'enableItemDetailsBanner', value: e.target.checked })}
                                    />
                                    <span />
                                </label>
                            </div>
                        </div>
                    </div>
                </section>

                <div className='khylo-set-save'>
                    <span>Changes start once you save them.</span>
                    <KhyloButton variant='primary' type='submit'>{globalize.translate('Save')}</KhyloButton>
                </div>
            </form>
        </SettingsPage>
    );
}
