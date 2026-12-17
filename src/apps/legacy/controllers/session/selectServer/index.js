import loading from 'components/loading/loading';
import { appRouter } from 'components/router/appRouter';
import layoutManager from 'components/layoutManager';
import libraryMenu from 'scripts/libraryMenu';
import appSettings from 'scripts/settings/appSettings';
import focusManager from 'components/focusManager';
import globalize from 'lib/globalize';
import confirm from 'components/confirm/confirm';
import Dashboard from 'utils/dashboard';
import { ConnectionState, ServerConnections } from 'lib/khylo-apiclient';

import 'components/khylo/ui/KhyloButton.scss';
import 'components/khylo/signin/auth.scss';

const addressOf = server => server.ManualAddress || server.LocalAddress || server.RemoteAddress || '';

export default function (view) {
    const list = view.querySelector('.servers');

    function showError(text) {
        view.querySelector('.khylo-auth__error').textContent = text;
    }

    function connectToServer(server) {
        showError('');
        loading.show();
        ServerConnections.connectToServer(server, {
            enableAutoLogin: appSettings.enableAutoLogin()
        }).then(function (result) {
            loading.hide();
            const apiClient = result.ApiClient;

            switch (result.State) {
                case ConnectionState.SignedIn:
                    Dashboard.onServerChanged(apiClient.getCurrentUserId(), apiClient.accessToken(), apiClient);
                    Dashboard.navigate('home');
                    break;

                case ConnectionState.ServerSignIn:
                    Dashboard.onServerChanged(null, null, apiClient);
                    Dashboard.navigate('login?serverid=' + result.Servers[0].Id);
                    break;

                case ConnectionState.ServerUpdateNeeded:
                    showError(globalize.translate('ServerUpdateNeeded', 'Khylo'));
                    break;

                default:
                    showError(globalize.translate('MessageUnableToConnectToServer'));
            }
        }).catch(err => {
            console.error('[selectServer] failed to connect', err);
            loading.hide();
            showError(globalize.translate('MessageUnableToConnectToServer'));
        });
    }

    function deleteServer(server) {
        confirm({
            title: globalize.translate('DeleteName', server.Name),
            text: globalize.translate('DeleteServerConfirmation'),
            confirmText: globalize.translate('Delete'),
            primary: 'delete'
        }).then(function () {
            loading.show();
            ServerConnections.deleteServer(server.Id).then(function () {
                loading.hide();
                loadServers();
            }).catch(err => {
                console.error('[selectServer] failed to delete server', err);
                loading.hide();
            });
        }).catch(() => {
            // confirm dialog closed
        });
    }

    function renderServer(server) {
        const row = document.createElement('div');
        row.className = 'khylo-auth__server';

        const connect = document.createElement('button');
        connect.type = 'button';
        const name = document.createElement('strong');
        name.textContent = server.Name;
        const address = document.createElement('small');
        address.textContent = addressOf(server);
        connect.append(name, address);
        connect.addEventListener('click', () => connectToServer(server));

        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'khylo-auth__link';
        remove.textContent = globalize.translate('Delete');
        remove.setAttribute('aria-label', globalize.translate('DeleteName', server.Name));
        remove.addEventListener('click', () => deleteServer(server));

        row.append(connect, remove);
        return row;
    }

    function onServersRetrieved(servers) {
        if (servers.length) {
            list.replaceChildren(...servers.map(renderServer));
        } else {
            const none = document.createElement('p');
            none.className = 'khylo-auth__none';
            none.textContent = globalize.translate('MessageNoServersAvailable');
            list.replaceChildren(none);
        }
        loading.hide();

        if (layoutManager.tv) {
            focusManager.autoFocus(view);
        }
    }

    function loadServers() {
        loading.show();
        ServerConnections.getAvailableServers().then(onServersRetrieved);
    }

    view.querySelector('.btnAddServer').addEventListener('click', () => appRouter.show('/addserver'));
    view.addEventListener('viewshow', function (e) {
        libraryMenu.setTitle(null);
        libraryMenu.setTransparentMenu(true);

        if (!e.detail.isRestored) {
            loadServers();
        }
    });
}
