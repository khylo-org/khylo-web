import { ServerConnections } from 'lib/khylo-apiclient';
import { getWatcherName } from '../../setupSession';
import { leaveStep, runStep } from '../../setupStep';

function onFinish(view) {
    const apiClient = ServerConnections.currentApiClient();
    void runStep(view, async () => {
        try {
            await apiClient.ajax({
                url: apiClient.getUrl('Startup/Complete'),
                type: 'POST'
            });
        } catch (error) {
            // Already finished: an earlier try got through but its answer didn't
            const info = await apiClient.getJSON(apiClient.getUrl('System/Info/Public')).catch(() => null);
            if (!info?.StartupWizardCompleted) throw error;
        }
    }, function () {
        window.location.href = '';
    });
}

export default function (view) {
    view.querySelector('.btnWizardNext').addEventListener('click', () => onFinish(view));
    view.addEventListener('viewhide', () => leaveStep(view));

    // With a separate admin, say which account to watch with
    view.addEventListener('viewshow', function () {
        const note = view.querySelector('.khyloWatchAccountNote');
        const name = getWatcherName();
        note.textContent = name ? `Sign in as ${name} to watch. The admin account is only for managing the server.` : '';
        note.classList.toggle('hide', !name);
    });

    // The address people open Khylo at in a browser: this computer's address on the home network, not 127.0.0.1
    const link = view.querySelector('.khyloServerAddress');
    if (link) {
        link.href = window.location.origin + window.location.pathname;
        link.textContent = window.location.host;

        const apiClient = ServerConnections.currentApiClient();
        apiClient.getJSON(apiClient.getUrl('System/Info/Public')).then(function (info) {
            if (!info?.HomeAddress) return;
            link.href = info.HomeAddress + window.location.pathname;
            link.textContent = info.HomeAddress.replace(/^https?:\/\//, '');
        }).catch(function () { /* the address on this page still works on this computer */ });
    }
}
