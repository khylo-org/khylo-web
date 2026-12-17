import toast from 'components/toast/toast';
import globalize from 'lib/globalize';
import { ServerConnections } from 'lib/khylo-apiclient';
import Dashboard from 'utils/dashboard';
import { rememberAdmin } from '../../setupSession';
import { leaveStep, runStep } from '../../setupStep';

import 'styles/dashboard.scss';
import 'elements/khylo-input/khylo-input';
import 'elements/khylo-button/khylo-button';

function nextWizardPage() {
    Dashboard.navigate('wizard/library')
        .catch(err => {
            console.error('[Wizard > User] error navigating to library setup', err);
        });
}

// Set when the admin already has a password (someone came back to this step): it's done, Next just goes on
let adminReady = false;

function submit(form) {
    const name = form.querySelector('#txtUsername').value.trim();
    const password = form.querySelector('#txtManualPassword').value;
    const apiClient = ServerConnections.currentApiClient();
    void runStep(form.closest('.page'), async () => {
        try {
            await apiClient.ajax({
                type: 'POST',
                data: JSON.stringify({ Name: name, Password: password }),
                url: apiClient.getUrl('Startup/User'),
                contentType: 'application/json'
            });
        } catch (error) {
            // The answer to an earlier try can get lost after the server took it; it refuses a second one then
            const user = await apiClient.getJSON(apiClient.getUrl('Startup/User')).catch(() => null);
            if (!user?.HasPassword || user.Name?.toLowerCase() !== name.toLowerCase()) throw error;
        }
    }, function () {
        // The Khylo setup steps later on sign in as this admin; only once the server has taken it
        rememberAdmin(name, password);
        nextWizardPage();
    });
}

function onSubmit(e) {
    const form = this;

    if (adminReady) {
        nextWizardPage();
    } else if (form.querySelector('#txtManualPassword').value != form.querySelector('#txtPasswordConfirm').value) {
        toast(globalize.translate('PasswordMatchError'));
    } else if (form.querySelector('#txtManualPassword').value.length < 8) {
        toast(globalize.translate('PasswordTooShortError'));
    } else {
        submit(form);
    }

    e.preventDefault();
    return false;
}

function onViewShow() {
    const page = this;
    const apiClient = ServerConnections.currentApiClient();
    void runStep(page, () => apiClient.getJSON(apiClient.getUrl('Startup/User')), function (user) {
        showUser(page, user);
    });
}

/** Fills the step in; when the admin already has a password, shows it as done instead of asking again. */
function showUser(page, user) {
    adminReady = Boolean(user.HasPassword);
    const username = page.querySelector('#txtUsername');
    username.value = user.Name || '';
    username.readOnly = adminReady;

    page.querySelectorAll('.khyloPasswordField').forEach(function (field) {
        field.classList.toggle('hide', adminReady);
        const input = field.querySelector('input');
        input.value = '';
        input.required = !adminReady;
    });

    const note = page.querySelector('.khyloAdminReady');
    note.textContent = adminReady ?
        (user.Name || 'Your administrator') + ' is set up with a password. Press Next to carry on. You can change the password later in Dashboard, Users.' :
        '';
    note.classList.toggle('hide', !adminReady);
}

export default function (view) {
    view.querySelector('.wizardUserForm').addEventListener('submit', onSubmit);
    view.addEventListener('viewshow', function () {
        document.querySelector('.skinHeader').classList.add('noHomeButtonHeader');
    });
    view.addEventListener('viewhide', function () {
        leaveStep(view);
        document.querySelector('.skinHeader').classList.remove('noHomeButtonHeader');
    });
    view.addEventListener('viewshow', onViewShow);
}
