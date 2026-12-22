import browser from '../../scripts/browser';
import dom from '../../utils/dom';
import './khylo-input.scss';
import 'webcomponents.js/webcomponents-lite';

const KhyloInputPrototype = Object.create(HTMLInputElement.prototype);

let inputId = 0;
let supportsFloatingLabel = false;

if (Object.getOwnPropertyDescriptor && Object.defineProperty) {
    const descriptor = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');

    // descriptor returning null in webos
    if (descriptor?.configurable) {
        const baseSetMethod = descriptor.set;
        descriptor.set = function (value) {
            baseSetMethod.call(this, value);

            this.dispatchEvent(new CustomEvent('valueset', {
                bubbles: false,
                cancelable: false
            }));
        };

        Object.defineProperty(HTMLInputElement.prototype, 'value', descriptor);
        supportsFloatingLabel = true;
    }
}

KhyloInputPrototype.createdCallback = function () {
    if (!this.id) {
        this.id = 'khyloinput' + inputId;
        inputId++;
    }

    if (this.classList.contains('khylo-input')) {
        return;
    }

    this.classList.add('khylo-input');

    const parentNode = this.parentNode;
    const document = this.ownerDocument;
    const label = document.createElement('label');
    label.innerText = this.getAttribute('label') || '';
    label.classList.add('inputLabel');
    label.classList.add('inputLabelUnfocused');

    label.htmlFor = this.id;
    parentNode.insertBefore(label, this);
    this.labelElement = label;

    dom.addEventListener(this, 'focus', function () {
        onChange.call(this);

        // For Samsung orsay devices
        if (document.attachIME) {
            document.attachIME(this);
        }

        label.classList.add('inputLabelFocused');
        label.classList.remove('inputLabelUnfocused');
    }, {
        passive: true
    });

    dom.addEventListener(this, 'blur', function () {
        onChange.call(this);
        label.classList.remove('inputLabelFocused');
        label.classList.add('inputLabelUnfocused');
    }, {
        passive: true
    });

    dom.addEventListener(this, 'change', onChange, {
        passive: true
    });
    dom.addEventListener(this, 'input', onChange, {
        passive: true
    });
    dom.addEventListener(this, 'valueset', onChange, {
        passive: true
    });

    //Make sure the IME pops up if this is the first/default element on the page
    if (browser.orsay && this === document.activeElement && document.attachIME) {
        document.attachIME(this);
    }
};

function onChange() {
    const label = this.labelElement;
    if (this.value) {
        label.classList.remove('inputLabel-float');
    } else {
        const instanceSupportsFloat = supportsFloatingLabel && this.type !== 'date' && this.type !== 'time';

        if (instanceSupportsFloat) {
            label.classList.add('inputLabel-float');
        }
    }
}

KhyloInputPrototype.attachedCallback = function () {
    this.labelElement.htmlFor = this.id;
    onChange.call(this);
};

KhyloInputPrototype.label = function (text) {
    this.labelElement.innerText = text;
};

document.registerElement('khylo-input', {
    prototype: KhyloInputPrototype,
    extends: 'input'
});

