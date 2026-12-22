import createDOMPurify from 'dompurify';
import markdownIt from 'markdown-it';

import { AppFeature } from 'constants/appFeature';
import { profileColor } from 'components/khylo/profiles/profileColor';
import { ServerConnections } from 'lib/khylo-apiclient';

import { appHost } from 'components/apphost';
import appSettings from 'scripts/settings/appSettings';
import loading from 'components/loading/loading';
import layoutManager from 'components/layoutManager';
import libraryMenu from 'scripts/libraryMenu';
import globalize from 'lib/globalize';
import Dashboard from 'utils/dashboard';
import { showCodeSignIn, mountInlineCodeSignIn } from 'components/khylo/signin/KhyloCodeSignIn';
import { isKhyloDesktop } from 'utils/khyloDesktop';

import 'components/khylo/ui/KhyloButton.scss';
import 'components/khylo/signin/auth.scss';

const domPurify = createDOMPurify();
domPurify.setConfig({
    // eslint-disable-next-line @typescript-eslint/naming-convention, sonarjs/regex-complexity -- DOMPurify config option; customizes its default regex
    ALLOWED_URI_REGEXP: /^(?:(?:https?|mailto|tel|callto|cid|xmpp|matrix|tg|whatsapp|signal|ircs?):|[^a-z]|[a-z+.-]+(?:[^-a-z+.:]|$))/i
});

const WELCOME_MS = 950;

/** Says what went wrong on the page itself; a wrong password also shakes the sheet once. */
function showError(page, text, isWrong) {
    const main = page.querySelector('.khylo-auth__main');
    page.querySelector('.khyloLoginError').textContent = text;
    page.querySelector('#txtManualPassword').setAttribute('aria-invalid', String(Boolean(isWrong)));
    main.classList.remove('khylo-auth__main--wrong');
    if (isWrong) {
        // Read the size, so the shake starts again when the last one has only just ended
        void main.offsetWidth;
        main.classList.add('khylo-auth__main--wrong');
    }
}

function authenticateUserByName(page, apiClient, url, username, password) {
    loading.show();
    showError(page, '');
    apiClient.authenticateUserByName(username, password).then(function (result) {
        const user = result.User;
        loading.hide();

        onLoginSuccessful(user.Id, result.AccessToken, apiClient, url, page, user.Name);
    }, function (response) {
        page.querySelector('#txtManualPassword').value = '';
        loading.hide();

        const UnauthorizedOrForbidden = [401, 403];
        if (UnauthorizedOrForbidden.includes(response.status)) {
            const messageKey = response.status === 401 ? 'MessageInvalidUser' : 'MessageUnauthorizedUser';
            showError(page, globalize.translate(messageKey), true);
        } else {
            showError(page, globalize.translate('MessageUnableToConnectToServer'));
        }
    });
}

// Shows a code and QR code; approving it on a signed-in device signs this one in
function authenticateQuickConnect(view, apiClient, targetUrl) {
    showCodeSignIn(apiClient, function (result) {
        onLoginSuccessful(result.User.Id, result.AccessToken, apiClient, targetUrl, view, result.User.Name);
    });
}

let unmountDesktopCodePanel = null;

function showDesktopCodePanel(view, apiClient, targetUrl) {
    const panel = view.querySelector('.khyloDesktopCodePanel');
    if (!panel || unmountDesktopCodePanel) return;
    panel.classList.remove('hide');
    view.querySelector('.khylo-auth__sheet').classList.add('khylo-auth__sheet--wide');
    view.querySelector('.btnQuick').classList.add('hide');
    unmountDesktopCodePanel = mountInlineCodeSignIn(panel, apiClient, function (result) {
        unmountDesktopCodePanel = null;
        onLoginSuccessful(result.User.Id, result.AccessToken, apiClient, targetUrl, view, result.User.Name);
    });
}

function hideDesktopCodePanel(view) {
    if (unmountDesktopCodePanel) {
        unmountDesktopCodePanel();
        unmountDesktopCodePanel = null;
    }
    view.querySelector('.khyloDesktopCodePanel')?.classList.add('hide');
    view.querySelector('.khylo-auth__sheet')?.classList.remove('khylo-auth__sheet--wide');
}

/** "Welcome back" for a moment, while the light behind it opens. Skipped for people who turned animations off. */
function showWelcome(page, name) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return Promise.resolve();
    const welcome = page.querySelector('.khylo-auth__welcome');
    const mark = document.createElement('span');
    mark.className = 'material-icons check';
    mark.setAttribute('aria-hidden', 'true');
    const title = document.createElement('strong');
    title.textContent = 'Welcome back';
    const who = document.createElement('small');
    who.textContent = name || '';
    welcome.replaceChildren(mark, title, who);
    page.querySelector('.khylo-auth').classList.add('khylo-auth--welcome');
    return new Promise(resolve => {
        setTimeout(resolve, WELCOME_MS);
    });
}

function onLoginSuccessful(id, accessToken, apiClient, url, page, name) {
    Dashboard.onServerChanged(id, accessToken, apiClient);
    const welcomed = showWelcome(page, name);
    apiClient.getCurrentUser().then(async function (user) {
        await welcomed;
        if (url && url !== '/home' && url !== 'home') {
            Dashboard.navigate(url);
        } else if (user?.Policy?.IsAdministrator) {
            Dashboard.navigate('dashboard');
        } else {
            Dashboard.navigate('home');
        }
    }).catch(function () {
        Dashboard.navigate(url || 'dashboard');
    });
}

function showManualForm(context, showCancel, focusPassword) {
    context.querySelector('.chkRememberLogin').checked = appSettings.enableAutoLogin();
    context.querySelector('.manualLoginForm').classList.remove('hide');
    context.querySelector('.visualLoginForm').classList.add('hide');
    context.querySelector('.btnManual').classList.add('hide');
    showError(context, '');

    if (focusPassword) {
        context.querySelector('#txtManualPassword').focus();
    } else {
        context.querySelector('#txtManualName').focus();
    }

    if (showCancel) {
        context.querySelector('.btnCancel').classList.remove('hide');
    } else {
        context.querySelector('.btnCancel').classList.add('hide');
    }
}

function loadUserList(context, apiClient, users) {
    const people = users.map(user => {
        const person = document.createElement('button');
        person.type = 'button';
        person.className = 'khylo-auth__person';
        person.dataset.haspw = String(user.HasPassword);
        person.dataset.username = user.Name;

        const picture = document.createElement('span');
        picture.setAttribute('aria-hidden', 'true');
        if (user.PrimaryImageTag) {
            const address = apiClient.getUserImageUrl(user.Id, { width: 240, tag: user.PrimaryImageTag, type: 'Primary' });
            picture.style.backgroundImage = `url("${address}")`;
        } else {
            picture.style.backgroundColor = profileColor(user.Id);
            picture.textContent = user.Name.charAt(0).toUpperCase();
        }

        const name = document.createElement('span');
        name.textContent = user.Name;
        person.append(picture, name);
        return person;
    });

    context.querySelector('#divUsers').replaceChildren(...people);
}

export default function (view, params) {
    function getApiClient() {
        const serverId = params.serverid;

        if (serverId) {
            return ServerConnections.getOrCreateApiClient(serverId);
        }

        return ApiClient;
    }

    function getTargetUrl() {
        if (params.url) {
            try {
                return decodeURIComponent(params.url);
            } catch (err) {
                console.warn('[LoginPage] unable to decode url param', params.url, err);
            }
        }

        return null;
    }

    function showVisualForm() {
        view.querySelector('.visualLoginForm').classList.remove('hide');
        view.querySelector('.manualLoginForm').classList.add('hide');
        view.querySelector('.btnManual').classList.remove('hide');
        view.querySelector('.btnCancel').classList.add('hide');
        showError(view, '');

        import('components/autoFocuser').then(({ default: autoFocuser }) => {
            autoFocuser.autoFocus(view);
        });
    }

    view.querySelector('#divUsers').addEventListener('click', function (e) {
        const person = e.target.closest('.khylo-auth__person');
        if (!person) return;

        const name = person.dataset.username;
        if (person.dataset.haspw === 'false') {
            authenticateUserByName(view, getApiClient(), getTargetUrl(), name, '');
        } else {
            view.querySelector('#txtManualName').value = name;
            view.querySelector('#txtManualPassword').value = '';
            showManualForm(view, true, true);
        }
    });
    view.querySelector('.btnShowPassword').addEventListener('click', function (e) {
        const button = e.currentTarget;
        const password = view.querySelector('#txtManualPassword');
        const isShown = password.type === 'password';
        password.type = isShown ? 'text' : 'password';
        button.setAttribute('aria-pressed', String(isShown));
        button.setAttribute('aria-label', isShown ? 'Hide password' : 'Show password');
        button.firstElementChild.className = `material-icons ${isShown ? 'visibility_off' : 'visibility'}`;
    });
    view.querySelector('.manualLoginForm').addEventListener('submit', function (e) {
        appSettings.enableAutoLogin(view.querySelector('.chkRememberLogin').checked);
        authenticateUserByName(view, getApiClient(), getTargetUrl(), view.querySelector('#txtManualName').value, view.querySelector('#txtManualPassword').value);
        e.preventDefault();
        return false;
    });
    view.querySelector('.btnForgotPassword').addEventListener('click', function () {
        Dashboard.navigate('forgotpassword');
    });
    view.querySelector('.btnCancel').addEventListener('click', showVisualForm);
    view.querySelector('.btnQuick').addEventListener('click', function () {
        authenticateQuickConnect(view, getApiClient(), getTargetUrl());
        return false;
    });
    view.querySelector('.btnManual').addEventListener('click', function () {
        view.querySelector('#txtManualName').value = '';
        showManualForm(view, true);
    });
    view.querySelector('.btnSelectServer').addEventListener('click', function () {
        Dashboard.selectServer();
    });

    view.addEventListener('viewshow', function () {
        loading.show();
        libraryMenu.setTransparentMenu(true);
        view.querySelector('.khylo-auth').classList.remove('khylo-auth--welcome');

        if (!appHost.supports(AppFeature.MultiServer)) {
            view.querySelector('.btnSelectServer').classList.add('hide');
        }

        const apiClient = getApiClient();
        const serverName = apiClient.serverInfo?.()?.Name;
        view.querySelector('.khyloLoginServer').textContent = serverName ? `to ${serverName}` : 'to your Khylo server';

        apiClient.getQuickConnect('Enabled')
            .then(enabled => {
                if (enabled === true) {
                    view.querySelector('.btnQuick').classList.remove('hide');
                    // The Windows app shows the code and QR code on the sign-in screen itself (Docs/SIGN_IN.md)
                    if (isKhyloDesktop()) showDesktopCodePanel(view, apiClient, getTargetUrl());
                }
            })
            .catch(() => {
                console.debug('Failed to get QuickConnect status');
            });

        apiClient.getPublicUsers().then(function (users) {
            if (users.length) {
                showVisualForm();
                loadUserList(view, apiClient, users);
            } else {
                view.querySelector('#txtManualName').value = '';
                showManualForm(view, false, false);
            }
        }).catch(function (err) {
            // Fall back to typing a name, so a failed request never leaves the screen loading
            console.error('[Login] failed to load public users', err);
            view.querySelector('#txtManualName').value = '';
            showManualForm(view, false, false);
        }).finally(function () {
            loading.hide();
        });
        apiClient.getJSON(apiClient.getUrl('Branding/Configuration')).then(function (options) {
            const loginDisclaimer = view.querySelector('.loginDisclaimer');

            // eslint-disable-next-line sonarjs/disabled-auto-escaping
            loginDisclaimer.innerHTML = domPurify.sanitize(markdownIt({ html: true }).render(options.LoginDisclaimer || ''));

            for (const elem of loginDisclaimer.querySelectorAll('a')) {
                elem.rel = 'noopener noreferrer';
                elem.target = '_blank';
                elem.classList.add('button-link');
                elem.setAttribute('is', 'khylo-linkbutton');

                if (layoutManager.tv) {
                    // Disable links navigation on TV
                    elem.tabIndex = -1;
                }
            }
        });
    });
    view.addEventListener('viewhide', function () {
        hideDesktopCodePanel(view);
        libraryMenu.setTransparentMenu(false);
    });
}

