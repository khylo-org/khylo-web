import { ServerConnections } from 'lib/khylo-apiclient';
import Dashboard from 'utils/dashboard';
import { leaveStep, runStep } from '../../setupStep';

import 'elements/khylo-checkbox/khylo-checkbox';
import 'elements/khylo-button/khylo-button';
import 'elements/khylo-select/khylo-select';

function save(page) {
    const apiClient = ServerConnections.currentApiClient();
    const config = {
        EnableRemoteAccess: page.querySelector('#chkRemoteAccess').checked
    };

    void runStep(page, () => apiClient.ajax({
        type: 'POST',
        data: JSON.stringify(config),
        url: apiClient.getUrl('Startup/RemoteAccess'),
        contentType: 'application/json'
    }), navigateToNextPage);
}

function navigateToNextPage() {
    Dashboard.navigate('wizard/khylo');
}

function onSubmit(e) {
    save(this.closest('.page'));
    e.preventDefault();
    return false;
}

export default function (view) {
    view.querySelector('.wizardSettingsForm').addEventListener('submit', onSubmit);
    view.addEventListener('viewshow', function () {
        document.querySelector('.skinHeader').classList.add('noHomeButtonHeader');

        const apiClient = ServerConnections.currentApiClient();

        // Coming back to this step shows what was saved, not the page's default
        apiClient.getJSON(apiClient.getUrl('Startup/RemoteAccess')).then(function (saved) {
            view.querySelector('#chkRemoteAccess').checked = saved?.EnableRemoteAccess !== false;
        }).catch(function () { /* keep the default */ });

        // The address phones and TVs on the home network can use (never this computer's own 127.0.0.1)
        apiClient.getJSON(apiClient.getUrl('System/Info/Public')).then(function (info) {
            if (!info?.HomeAddress) return;
            view.querySelector('.khyloLocalAddress').textContent = info.HomeAddress;
            view.querySelector('.khyloHomeAddress').hidden = false;
        }).catch(function () { /* the tip is optional */ });
    });
    view.addEventListener('viewhide', function () {
        leaveStep(view);
        document.querySelector('.skinHeader').classList.remove('noHomeButtonHeader');
    });
}
