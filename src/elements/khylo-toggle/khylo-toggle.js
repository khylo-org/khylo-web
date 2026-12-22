import './khylo-toggle.scss';
import 'webcomponents.js/webcomponents-lite';

const KhyloTogglePrototype = Object.create(HTMLInputElement.prototype);

function onKeyDown(e) {
    // Don't submit form on enter
    if (e.keyCode === 13) {
        e.preventDefault();

        this.checked = !this.checked;

        this.dispatchEvent(new CustomEvent('change', {
            bubbles: true
        }));

        return false;
    }
}

KhyloTogglePrototype.attachedCallback = function () {
    if (this.getAttribute('data-khylotoggle') === 'true') {
        return;
    }

    this.setAttribute('data-khylotoggle', 'true');

    this.classList.add('mdl-switch__input');

    const labelElement = this.parentNode;
    labelElement.classList.add('mdl-switch');
    labelElement.classList.add('mdl-js-switch');

    const labelTextElement = labelElement.querySelector('span');

    labelElement.insertAdjacentHTML('beforeend', '<div class="mdl-switch__trackContainer"><div class="mdl-switch__track"></div><div class="mdl-switch__thumb"><span class="mdl-switch__focus-helper"></span></div></div>');

    labelTextElement.classList.add('toggleButtonLabel');
    labelTextElement.classList.add('mdl-switch__label');

    this.addEventListener('keydown', onKeyDown);
};

document.registerElement('khylo-toggle', {
    prototype: KhyloTogglePrototype,
    extends: 'input'
});

