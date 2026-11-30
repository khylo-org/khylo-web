import globalize from 'lib/globalize';
import ServerConnections from 'lib/khylo-apiclient/ServerConnections';
import Dashboard from 'utils/dashboard';

// After a PIN reset the password IS the PIN, so the page goes straight on to choosing a new one (signed in with the PIN)
function showChoosePassword(view, userName, pin) {
    const old = view.querySelector('form');
    const form = document.createElement('form');
    form.className = 'forgotPasswordPinForm';
    form.style.cssText = 'text-align: left; margin: 0 auto; max-width: 34em;';
    form.innerHTML = `
        <h2>${globalize.translate('HeaderPasswordReset')}</h2>
        <p class="khyloResetFor"></p>
        <div class="inputContainer">
            <input is="khylo-input" type="password" id="txtNewPassword" label="New password" autocomplete="new-password" required="required"/>
        </div>
        <div class="inputContainer">
            <input is="khylo-input" type="password" id="txtNewPasswordConfirm" label="New password again" autocomplete="new-password" required="required"/>
        </div>
        <p class="fieldDescription khyloResetError" style="color: #ef8f8f;"></p>
        <button is="khylo-button" type="submit" class="raised submit block"><span>Save and sign in</span></button>`;
    form.querySelector('.khyloResetFor').textContent = `The PIN worked. Choose a new password for ${userName}.`;
    old.replaceWith(form);

    form.addEventListener('submit', function (e) {
        e.preventDefault();
        const password = form.querySelector('#txtNewPassword').value;
        const showError = (text) => {
            form.querySelector('.khyloResetError').textContent = text;
        };
        if (password !== form.querySelector('#txtNewPasswordConfirm').value) {
            showError('The two passwords aren\'t the same.');
            return;
        }

        const apiClient = ServerConnections.currentApiClient();
        apiClient.authenticateUserByName(userName, pin).then(function (result) {
            Dashboard.onServerChanged(result.User.Id, result.AccessToken, apiClient);
            return apiClient.updateUserPassword(result.User.Id, pin, password).then(function () {
                Dashboard.navigate(result.User.Policy?.IsAdministrator ? 'dashboard' : 'home');
            });
        }).catch(function (err) {
            // The server says what is wrong with the new password (too short, too common and so on)
            Promise.resolve(err?.text ? err.text() : '').then(function (text) {
                showError(text || 'Couldn\'t set the new password. Try again.');
            });
        });
    });

    form.querySelector('#txtNewPassword').focus();
}

function processForgotPasswordResult(view, pin, result) {
    if (result.Success && result.UsersReset?.length === 1) {
        showChoosePassword(view, result.UsersReset[0], pin);
        return;
    }

    if (result.Success) {
        let msg = globalize.translate('MessagePasswordResetForUsers');
        msg += '<br/>';
        msg += '<br/>';
        msg += result.UsersReset.join('<br/>');
        Dashboard.alert({
            message: msg,
            title: globalize.translate('HeaderPasswordReset'),
            callback: function () {
                window.location.href = '';
            }
        });
        return;
    }

    Dashboard.alert({
        message: globalize.translate('MessageInvalidForgotPasswordPin'),
        title: globalize.translate('HeaderPasswordReset')
    });
}

export default function (view) {
    function onSubmit(e) {
        const pin = view.querySelector('#txtPin').value.trim();
        ApiClient.ajax({
            type: 'POST',
            url: ApiClient.getUrl('Users/ForgotPassword/Pin'),
            dataType: 'json',
            data: JSON.stringify({
                Pin: pin
            }),
            contentType: 'application/json'
        }).then(function (result) {
            processForgotPasswordResult(view, pin, result);
        }, function () {
            processForgotPasswordResult(view, pin, { Success: false });
        });
        e.preventDefault();
        return false;
    }

    view.querySelector('form').addEventListener('submit', onSubmit);

    view.querySelector('#txtPin').focus();
}
