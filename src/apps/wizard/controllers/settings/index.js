import { ServerConnections } from 'lib/khylo-apiclient';
import Dashboard from 'utils/dashboard';
import { leaveStep, runStep } from '../../setupStep';

import 'elements/khylo-button/khylo-button';
import 'elements/khylo-checkbox/khylo-checkbox';
import 'elements/khylo-select/khylo-select';

function save(page) {
    const apiClient = ServerConnections.currentApiClient();
    void runStep(page, async () => {
        const config = await apiClient.getJSON(apiClient.getUrl('Startup/Configuration'));
        config.PreferredMetadataLanguage = page.querySelector('#selectLanguage').value;
        config.MetadataCountryCode = page.querySelector('#selectCountry').value;
        await apiClient.ajax({
            type: 'POST',
            data: JSON.stringify(config),
            url: apiClient.getUrl('Startup/Configuration'),
            contentType: 'application/json'
        });
    }, navigateToNextPage);
}

function populateLanguages(select, languages) {
    let html = '';
    html += "<option value=''></option>";

    for (let i = 0, length = languages.length; i < length; i++) {
        const culture = languages[i];
        html += "<option value='" + culture.TwoLetterISOLanguageName + "'>" + culture.DisplayName + '</option>';
    }

    select.innerHTML = html;
}

function populateCountries(select, allCountries) {
    let html = '';
    html += "<option value=''></option>";

    for (let i = 0, length = allCountries.length; i < length; i++) {
        const culture = allCountries[i];
        html += "<option value='" + culture.TwoLetterISORegionName + "'>" + culture.DisplayName + '</option>';
    }

    select.innerHTML = html;
}

function reloadData(page, config, cultures, countries) {
    populateLanguages(page.querySelector('#selectLanguage'), cultures);
    populateCountries(page.querySelector('#selectCountry'), countries);
    page.querySelector('#selectLanguage').value = config.PreferredMetadataLanguage;
    page.querySelector('#selectCountry').value = config.MetadataCountryCode;
}

function reload(page) {
    const apiClient = ServerConnections.currentApiClient();
    void runStep(page, () => Promise.all([
        apiClient.getJSON(apiClient.getUrl('Startup/Configuration')),
        apiClient.getCultures(),
        apiClient.getCountries()
    ]), function (responses) {
        reloadData(page, responses[0], responses[1], responses[2]);
    });
}

function navigateToNextPage() {
    Dashboard.navigate('wizard/remoteaccess');
}

function onSubmit(e) {
    const page = this.closest('.page');
    // Without the lists there is nothing chosen to save: get them first
    if (page.querySelector('#selectLanguage').options.length) save(page);
    else reload(page);
    e.preventDefault();
    return false;
}

export default function (view) {
    view.querySelector('.wizardSettingsForm').addEventListener('submit', onSubmit);
    view.addEventListener('viewshow', function () {
        document.querySelector('.skinHeader').classList.add('noHomeButtonHeader');
        reload(this);
    });
    view.addEventListener('viewhide', function () {
        leaveStep(view);
        document.querySelector('.skinHeader').classList.remove('noHomeButtonHeader');
    });
}
