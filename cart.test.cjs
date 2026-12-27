const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const script = fs.readFileSync(path.join(__dirname, 'script.js'), 'utf8');

// Load the real browser script in an isolated VM with minimal DOM/storage
// doubles. No copied cart implementation, network, or third-party packages.
function setup({ stored = null, readFails = false, writeFails = false } = {}) {
    const elements = new Map();
    let activeElement;
    function element(id) {
        if (elements.has(id)) return elements.get(id);
        const classes = new Set();
        const handlers = new Map();
        const attributes = new Map();
        const el = {
            _html: '',
            children: [],
            dataset: {},
            inert: id === 'cart-sidebar',
            isConnected: true,
            textContent: '',
            classes,
            classList: {
                add(name) { classes.add(name); },
                remove(name) { classes.delete(name); },
                contains(name) { return classes.has(name); },
                toggle(name, enabled) {
                    if (enabled) classes.add(name);
                    else classes.delete(name);
                }
            },
            setAttribute(name, value) { attributes.set(name, value); },
            getAttribute(name) { return attributes.get(name); },
            removeAttribute(name) { attributes.delete(name); },
            contains(child) { return child === this || this.children.includes(child); },
            focus() { activeElement = this; },
            get innerHTML() { return this._html; },
            set innerHTML(value) {
                this._html = value;
                for (const child of this.children) {
                    child.isConnected = false;
                    if (activeElement === child) activeElement = element('body');
                }
                this.children = [];
                if (id === 'cart-items' || id === 'cart-footer') {
                    for (const match of value.matchAll(/<button\b([^>]*)>/g)) {
                        const data = match[1];
                        const child = {
                            dataset: {
                                action: data.match(/data-action="([^"]+)"/)?.[1],
                                id: data.match(/data-id="([^"]+)"/)?.[1]
                            },
                            disabled: /\bdisabled\b/.test(data),
                            isConnected: true,
                            focus() { activeElement = this; }
                        };
                        this.children.push(child);
                    }
                }
            },
            querySelectorAll(selector) {
                if (id === 'cart-sidebar') {
                    assert.equal(selector, 'button:not([disabled])');
                    return [element('cart-close'), ...element('cart-items').children, ...element('cart-footer').children]
                        .filter(child => !child.disabled);
                }
                assert.equal(selector, 'button[data-action]:not([disabled])');
                return this.children.filter(child => !child.disabled);
            },
            querySelector(selector) {
                assert.equal(selector, '.checkout-btn');
                return this.children[0];
            },
            addEventListener(type, listener) { handlers.set(type, listener); },
            fire(type, event) { handlers.get(type)?.(event); }
        };
        if (id === 'cart-sidebar') attributes.set('aria-hidden', 'true');
        if (id === 'cart-toggle') attributes.set('aria-expanded', 'false');
        elements.set(id, el);
        return el;
    }

    const docHandlers = new Map();
    const windowHandlers = new Map();
    const storage = {
        value: stored,
        reads: 0,
        writes: 0,
        readFails,
        writeFails,
        getItem(key) {
            assert.equal(key, 'cart');
            this.reads++;
            if (this.readFails) throw new Error('Storage read unavailable');
            return this.value;
        },
        setItem(key, value) {
            assert.equal(key, 'cart');
            this.writes++;
            if (this.writeFails) throw new Error('Storage write unavailable');
            this.value = value;
        }
    };

    const context = vm.createContext({
        localStorage: storage,
        window: { addEventListener(type, listener) { windowHandlers.set(type, listener); } },
        document: {
            getElementById: element,
            get activeElement() { return activeElement; },
            body: element('body'),
            querySelectorAll(selector) {
                if (selector === '#cart-count') return [element('cart-count')];
                assert.equal(selector, 'header, main, footer');
                return ['header', 'main', 'footer'].map(element);
            },
            addEventListener(type, listener) { docHandlers.set(type, listener); }
        },
        setTimeout: () => 1,
        clearTimeout: () => {}
    });

    vm.runInContext(script, context, { filename: 'script.js' });
    const run = expression => vm.runInContext(expression, context);
    const ready = () => docHandlers.get('DOMContentLoaded')();
    function click(id, dataset = {}) {
        element(id).fire('click', { target: { closest: () => ({ dataset }) } });
    }
    const cart = () => JSON.parse(run('JSON.stringify(getCart())'));
    const key = (key, shiftKey = false) => {
        let prevented = false;
        docHandlers.get('keydown')({ key, shiftKey, preventDefault() { prevented = true; } });
        return prevented;
    };
    function storageChange(key, value, area = storage) {
        if (area === storage && (key === 'cart' || key === null)) storage.value = value;
        windowHandlers.get('storage')?.({ key, storageArea: area, newValue: value });
    }
    return { element, click, ready, run, cart, storage, docHandlers, key, storageChange, focused: () => activeElement };
}

test('invalid JSON, primitives, and non-array cart data load as an empty cart', () => {
    for (const stored of [null, '{invalid', 'null', '123', '"cart"', '{"id":1,"quantity":3}']) {
        const app = setup({ stored });
        app.ready();
        assert.deepEqual(app.cart(), []);
        assert.equal(app.element('cart-count').textContent, 0);
        app.click('cart-toggle');
        assert.match(app.element('cart-items').innerHTML, /Your cart is empty/);
    }
});

test('normalization uses catalogue data, combines duplicate IDs, and rejects invalid entries', () => {
    const markup = '<img src=x onerror=alert(1)>';
    const app = setup({
        stored: JSON.stringify([
            null, [], 'invalid', {}, { id: 42, quantity: 1 }, { id: '1', quantity: 1 },
            { id: 1, quantity: 2, name: markup, price: 1, image: markup },
            { id: 1, quantity: 3 }, { id: 2, quantity: -1 }, { id: 2, quantity: 0 },
            { id: 2, quantity: 1.5 }, { id: 2, quantity: '3' }, { id: 2, quantity: null },
            { id: 5, quantity: Number.MAX_SAFE_INTEGER + 1 },
            { id: 3, quantity: 1 }
        ])
    });
    app.ready();
    const cart = app.cart();
    assert.deepEqual(cart.map(({ id, quantity, price }) => ({ id, quantity, price })), [
        { id: 1, quantity: 5, price: 850 },
        { id: 3, quantity: 1, price: 1200 }
    ]);
    assert.equal(app.element('cart-count').textContent, 6);
    app.click('cart-toggle');
    const html = app.element('cart-items').innerHTML;
    assert.match(html, /Hand-Knit Cotton Tote Bag/);
    assert.match(html, /images\/tote-bag\.jpg/);
    assert.doesNotMatch(html, /onerror|alert\(1\)/);
    assert.match(app.element('cart-footer').innerHTML, /₹5,450/);
});

test('normal add, quantity, remove, badge, toast and empty-cart flows persist', () => {
    const app = setup();
    app.ready();
    app.click('product-grid', { id: '1' });
    app.click('product-grid', { id: '1' });
    app.click('product-grid', { id: '2' });
    assert.equal(app.element('cart-count').textContent, 3);
    assert.equal(app.element('cart-count').classes.has('has-items'), true);
    assert.match(app.element('toast').textContent, /added to cart!/);

    // Use a new script context to model a page reload.
    const reloaded = setup({ stored: app.storage.value });
    reloaded.ready();
    assert.equal(reloaded.element('cart-count').textContent, 3);
    reloaded.click('cart-toggle');
    assert.match(reloaded.element('cart-footer').innerHTML, /₹1,950/);
    reloaded.click('cart-items', { id: '1', action: 'decrease' });
    assert.equal(reloaded.element('cart-count').textContent, 2);
    assert.match(reloaded.element('cart-footer').innerHTML, /₹1,100/);
    reloaded.click('cart-items', { id: '1', action: 'remove' });
    reloaded.click('cart-items', { id: '2', action: 'decrease' });
    assert.deepEqual(reloaded.cart(), []);
    assert.equal(reloaded.element('cart-count').textContent, 0);
    assert.equal(reloaded.element('cart-count').classes.has('has-items'), false);
    assert.match(reloaded.element('cart-items').innerHTML, /Your cart is empty/);
    assert.equal(reloaded.element('cart-footer').innerHTML, '');
    assert.equal(reloaded.storage.value, '[]');
});

test('oversized and duplicate quantities are capped and cannot increase beyond maximum', () => {
    const app = setup({
        stored: JSON.stringify([
            { id: 1, quantity: Number.MAX_SAFE_INTEGER },
            { id: 1, quantity: 20 }
        ])
    });
    app.ready();
    app.click('cart-toggle');
    assert.equal(app.cart()[0].quantity, 999);
    assert.match(app.element('cart-items').innerHTML, /data-action="increase" data-id="1" disabled/);
    app.click('product-grid', { id: '1' });
    assert.match(app.element('toast').textContent, /Maximum quantity is 999/);
    app.click('cart-items', { id: '1', action: 'increase' });
    assert.equal(app.cart()[0].quantity, 999);
    app.click('cart-items', { id: '1', action: 'decrease' });
    assert.equal(app.cart()[0].quantity, 998);
    assert.doesNotMatch(app.element('cart-items').innerHTML, /data-action="increase" data-id="1" disabled/);
});

test('denied storage reads leave the cart usable in memory', () => {
    const app = setup({ readFails: true });
    app.ready();
    app.click('product-grid', { id: '4' });
    app.click('product-grid', { id: '4' });
    app.click('cart-toggle');
    assert.equal(app.element('cart-count').textContent, 2);
    assert.match(app.element('cart-footer').innerHTML, /₹1,300/);
    assert.equal(app.storage.reads, 1);
    assert.equal(app.storage.writes, 0);
});

test('a failed write retains the new cart rather than re-reading stale persistence', () => {
    const app = setup({
        stored: JSON.stringify([{ id: 1, quantity: 1 }]),
        writeFails: true
    });
    app.ready();
    app.click('product-grid', { id: '1' });
    app.click('product-grid', { id: '2' });
    app.click('cart-toggle');
    assert.equal(app.element('cart-count').textContent, 3);
    assert.match(app.element('cart-footer').innerHTML, /₹1,950/);
    assert.equal(app.storage.writes, 1);
    assert.equal(JSON.parse(app.storage.value).length, 1);
    app.click('cart-items', { id: '1', action: 'remove' });
    assert.equal(app.element('cart-count').textContent, 1);
    assert.match(app.element('cart-footer').innerHTML, /₹250/);
});

test('a read failure after a successful read keeps the last known cart', () => {
    const app = setup({ stored: JSON.stringify([{ id: 3, quantity: 2 }]) });
    app.ready();
    app.storage.readFails = true;
    app.click('cart-toggle');
    assert.equal(app.cart()[0].quantity, 2);
    app.click('cart-items', { id: '3', action: 'increase' });
    assert.equal(app.element('cart-count').textContent, 3);
    assert.match(app.element('cart-footer').innerHTML, /₹3,600/);
});

test('both pages expose a closed modal, correct current navigation and a labelled cart opener', () => {
    for (const page of ['index.html', 'about.html']) {
        const html = fs.readFileSync(path.join(__dirname, page), 'utf8');
        assert.match(html, /id="cart-toggle"[^>]*aria-haspopup="dialog"[^>]*aria-controls="cart-sidebar"[^>]*aria-expanded="false"/);
        assert.match(html, /id="cart-sidebar"[^>]*role="dialog"[^>]*aria-modal="true"[^>]*aria-labelledby="cart-title"[^>]*aria-hidden="true" inert/);
        assert.match(html, /id="cart-title">Your Cart/);
        assert.equal((html.match(/aria-current="page"/g) || []).length, 1);
    }
});

test('drawer opens with focus inside, traps Tab, and restores focus on Escape or overlay dismissal', () => {
    const app = setup({ stored: JSON.stringify([{ id: 1, quantity: 1 }]) });
    app.ready();
    assert.equal(app.element('cart-toggle').getAttribute('aria-label'), 'Open cart, 1 item');
    assert.equal(app.element('cart-sidebar').inert, true);
    assert.equal(app.key('Escape'), false);
    const toggle = app.element('cart-toggle');
    toggle.focus();
    app.click('cart-toggle');
    assert.equal(app.focused(), app.element('cart-close'));
    assert.equal(app.element('cart-sidebar').inert, false);
    assert.equal(app.element('cart-sidebar').getAttribute('aria-hidden'), undefined);
    assert.equal(toggle.getAttribute('aria-expanded'), 'true');
    assert.equal(app.element('body').classes.has('cart-open'), true);
    for (const id of ['header', 'main', 'footer']) assert.equal(app.element(id).inert, true);
    assert.equal(app.key('Tab', true), true);
    assert.equal(app.focused(), app.element('cart-footer').children[0]);
    assert.equal(app.key('Tab'), true);
    assert.equal(app.focused(), app.element('cart-close'));
    assert.equal(app.key('Tab'), false);
    assert.equal(app.key('Escape'), true);
    assert.equal(app.focused(), toggle);
    assert.equal(toggle.getAttribute('aria-expanded'), 'false');
    assert.equal(app.element('cart-sidebar').inert, true);
    assert.equal(app.element('cart-sidebar').getAttribute('aria-hidden'), 'true');
    assert.equal(app.element('body').classes.has('cart-open'), false);
    for (const id of ['header', 'main', 'footer']) assert.equal(app.element(id).inert, false);
    app.click('cart-toggle');
    app.click('cart-overlay');
    assert.equal(app.focused(), toggle);
});

test('cart control focus survives rerender, skips a disabled quantity button, and falls back after removal', () => {
    const app = setup({ stored: JSON.stringify([{ id: 1, quantity: 998 }, { id: 2, quantity: 1 }]) });
    app.ready();
    app.element('cart-toggle').focus();
    app.click('cart-toggle');
    const find = (id, action) => app.element('cart-items').children.find(c => c.dataset.id === id && c.dataset.action === action);
    find('1', 'increase').focus();
    app.click('cart-items', { id: '1', action: 'increase' });
    assert.equal(find('1', 'increase').disabled, true);
    assert.equal(app.focused(), find('1', 'decrease'));
    app.click('cart-items', { id: '1', action: 'decrease' });
    assert.equal(app.focused(), find('1', 'decrease'));
    find('1', 'remove').focus();
    app.click('cart-items', { id: '1', action: 'remove' });
    assert.equal(app.focused(), find('2', 'decrease'));
    app.click('cart-items', { id: '2', action: 'decrease' });
    assert.equal(app.focused(), app.element('cart-close'));
    assert.equal(app.element('cart-toggle').getAttribute('aria-label'), 'Open cart, 0 items');
    assert.equal(app.key('Tab'), true);
    assert.equal(app.focused(), app.element('cart-close'));
});

test('cross-tab updates refresh the badge, open drawer and total while preserving focus', () => {
    const app = setup({ stored: JSON.stringify([{ id: 1, quantity: 1 }]) });
    app.ready();
    app.click('cart-toggle');
    app.element('cart-items').children[1].focus();
    app.storageChange('cart', JSON.stringify([{ id: 1, quantity: 3 }, { id: 2, quantity: 2 }]));
    assert.equal(app.element('cart-count').textContent, 5);
    assert.equal(app.element('cart-toggle').getAttribute('aria-label'), 'Open cart, 5 items');
    assert.match(app.element('cart-footer').innerHTML, /₹3,050/);
    assert.equal(app.focused().dataset.action, 'increase');
    assert.equal(app.focused().dataset.id, '1');
    assert.equal(app.storage.writes, 0);
    app.storageChange(null, null);
    assert.equal(app.element('cart-count').textContent, 0);
    assert.match(app.element('cart-items').innerHTML, /Your cart is empty/);
    assert.equal(app.focused(), app.element('cart-close'));
});

test('closed cart badge syncs without rendering a hidden drawer or reacting to unrelated storage', () => {
    const app = setup();
    app.ready();
    const reads = app.storage.reads;
    app.storageChange('theme', 'dark');
    app.storageChange('cart', '[]', {});
    assert.equal(app.storage.reads, reads);
    app.storageChange('cart', JSON.stringify([{ id: 3, quantity: 2 }]));
    assert.equal(app.element('cart-count').textContent, 2);
    assert.equal(app.element('cart-items').innerHTML, '');
    app.click('cart-toggle');
    assert.match(app.element('cart-footer').innerHTML, /₹2,400/);
});

test('a storage event cannot overwrite the in-memory cart after a failed write', () => {
    const app = setup({ writeFails: true });
    app.ready();
    app.click('product-grid', { id: '2' });
    const reads = app.storage.reads;
    app.storageChange('cart', JSON.stringify([{ id: 1, quantity: 5 }]));
    assert.equal(app.element('cart-count').textContent, 1);
    assert.equal(app.storage.reads, reads);
    assert.equal(app.cart()[0].id, 2);
});
