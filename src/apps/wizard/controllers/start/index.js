import { ServerConnections } from 'lib/khylo-apiclient';
import Dashboard from 'utils/dashboard';
import dom from 'utils/dom';
import { leaveStep, runStep } from '../../setupStep';

import 'elements/khylo-button/khylo-button';
import 'elements/khylo-select/khylo-select';

function loadPage(page, systemInfo, config, languageOptions) {
    const serverNameElem = page.querySelector('#txtServerName');
    serverNameElem.value = config.ServerName || systemInfo.ServerName;

    const languageElem = page.querySelector('#selectLocalizationLanguage');
    languageElem.innerHTML = languageOptions.map(function (l) {
        return '<option value="' + l.Value + '">' + l.Name + '</option>';
    }).join('');
    languageElem.value = config.UICulture;
}

function load(page) {
    const apiClient = ServerConnections.currentApiClient();
    void runStep(page, () => Promise.all([
        apiClient.getPublicSystemInfo(),
        apiClient.getJSON(apiClient.getUrl('Startup/Configuration')),
        apiClient.getJSON(apiClient.getUrl('Localization/Options'))
    ]), ([ systemInfo, config, languageOptions ]) => {
        loadPage(page, systemInfo, config, languageOptions);
    });
}

function save(page) {
    const apiClient = ServerConnections.currentApiClient();
    void runStep(page, async () => {
        const config = await apiClient.getJSON(apiClient.getUrl('Startup/Configuration'));
        config.ServerName = page.querySelector('#txtServerName').value;
        config.UICulture = page.querySelector('#selectLocalizationLanguage').value;

        await apiClient.ajax({
            type: 'POST',
            data: JSON.stringify(config),
            url: apiClient.getUrl('Startup/Configuration'),
            contentType: 'application/json'
        });
    }, function () {
        Dashboard.navigate('wizard/user');
    });
}

function onSubmit(e) {
    e.preventDefault();
    const page = dom.parentWithClass(this, 'page');
    // Without the list of languages there is nothing chosen to save: get it first
    if (page.querySelector('#selectLocalizationLanguage').options.length) save(page);
    else load(page);
}

export default function (view) {
    view.querySelector('.wizardStartForm').addEventListener('submit', onSubmit);

    view.addEventListener('viewshow', function () {
        document.querySelector('.skinHeader').classList.add('noHomeButtonHeader');
        load(view);
    });

    view.addEventListener('viewhide', function () {
        leaveStep(view);
        document.querySelector('.skinHeader').classList.remove('noHomeButtonHeader');
    });
}
