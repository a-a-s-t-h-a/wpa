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
    function element(id) {
        if (elements.has(id)) return elements.get(id);
        const classes = new Set();
        const handlers = new Map();
        const el = {
            innerHTML: '',
            textContent: '',
            classes,
            classList: {
                add(name) { classes.add(name); },
                remove(name) { classes.delete(name); },
                toggle(name, enabled) {
                    if (enabled) classes.add(name);
                    else classes.delete(name);
                }
            },
            addEventListener(type, listener) { handlers.set(type, listener); },
            fire(type, event) { handlers.get(type)?.(event); }
        };
        elements.set(id, el);
        return el;
    }

    const docHandlers = new Map();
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
        document: {
            getElementById: element,
            querySelectorAll(selector) {
                assert.equal(selector, '#cart-count');
                return [element('cart-count')];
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
    return { element, click, ready, run, cart, storage, docHandlers };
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
