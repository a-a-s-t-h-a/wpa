const products = [
    {
        id: 1,
        name: "Hand-Knit Cotton Tote Bag",
        price: 850,
        tag: "Bestseller",
        image: "images/tote-bag.jpg",
        description: "Handwoven from 100% organic cotton with natural dyes."
    },
    {
        id: 2,
        name: "Custom Beaded Phone Charm",
        price: 250,
        tag: "Custom Order",
        image: "images/phone-charm.jpg",
        description: "Intricate beadwork, customizable in your choice of colors."
    },
    {
        id: 3,
        name: "Embroidered  Kurti",
        price: 1200,
        tag: "New Arrival",
        image: "images/kurti.jpg",
        description: "Traditional embroidery on soft, breathable cotton fabric."
    },
    {
        id: 4,
        name: "Macramé Wall Hanging",
        price: 650,
        tag: "Handmade",
        image: "images/macrame.jpg",
        description: "Boho-style wall décor knotted by hand using natural cotton rope."
    },
    {
        id: 5,
        name: "Crochet Bucket Hat",
        price: 480,
        tag: "Limited",
        image: "images/crochet-hat.jpg",
        description: "Lightweight summer hat crocheted in pastel cotton yarn."
    }
];

const MAX_CART_QUANTITY = 999;
let memoryCart = [];
let storageAvailable = true;

// Storage is untrusted. Only accept catalogue IDs and positive whole quantities;
// reconstruct all display fields and prices from the application's catalogue.
function normalizeCart(cart) {
    if (!Array.isArray(cart)) return [];

    const items = new Map();
    for (const entry of cart) {
        if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
        const product = products.find(p => p.id === entry.id);
        if (!product || !Number.isSafeInteger(entry.quantity) || entry.quantity <= 0) continue;

        const quantity = Math.min(entry.quantity, MAX_CART_QUANTITY);
        const existing = items.get(product.id);
        if (existing) {
            existing.quantity = Math.min(existing.quantity + quantity, MAX_CART_QUANTITY);
        } else {
            items.set(product.id, {
                id: product.id,
                name: product.name,
                price: product.price,
                image: product.image,
                quantity
            });
        }
    }
    return Array.from(items.values());
}

function getCart() {
    if (!storageAvailable) return normalizeCart(memoryCart);

    let stored;
    try {
        stored = localStorage.getItem('cart');
    } catch {
        storageAvailable = false;
        return normalizeCart(memoryCart);
    }

    try {
        memoryCart = normalizeCart(JSON.parse(stored));
    } catch {
        memoryCart = [];
    }
    return normalizeCart(memoryCart);
}

function saveCart(cart) {
    memoryCart = normalizeCart(cart);
    if (!storageAvailable) return;

    try {
        localStorage.setItem('cart', JSON.stringify(memoryCart));
    } catch {
        // Do not read stale persisted data after a failed write. The cart stays
        // usable for the rest of this page visit, even without browser storage.
        storageAvailable = false;
    }
}

function cartTotal(cart) {
    return cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
}

function cartCount(cart) {
    return cart.reduce((sum, item) => sum + item.quantity, 0);
}

function addToCart(productId) {
    const product = products.find(p => p.id === productId);
    if (!product) return;

    const cart = getCart();
    const existing = cart.find(item => item.id === productId);
    if (existing) {
        if (existing.quantity >= MAX_CART_QUANTITY) {
            showToast(`Maximum quantity is ${MAX_CART_QUANTITY} per product.`);
            return;
        }
        existing.quantity++;
    } else {
        cart.push({ id: product.id, name: product.name, price: product.price, image: product.image, quantity: 1 });
    }

    saveCart(cart);
    updateCartDisplay();
    showToast(`${product.name} added to cart!`);
}

function removeFromCart(productId) {
    saveCart(getCart().filter(item => item.id !== productId));
    updateCartDisplay();
    renderCartSidebar();
}

function changeQuantity(productId, delta) {
    const cart = getCart();
    const item = cart.find(i => i.id === productId);
    if (!item) return;
    item.quantity = Math.min(item.quantity + delta, MAX_CART_QUANTITY);
    if (item.quantity <= 0) { removeFromCart(productId); return; }
    saveCart(cart);
    updateCartDisplay();
    renderCartSidebar();
}

function updateCartDisplay() {
    const count = cartCount(getCart());
    document.querySelectorAll('#cart-count').forEach(el => {
        el.textContent = count;
        el.classList.toggle('has-items', count > 0);
    });
    document.getElementById('cart-toggle')?.setAttribute(
        'aria-label', `Open cart, ${count} ${count === 1 ? 'item' : 'items'}`
    );
}

function renderCartSidebar() {
    const cart = getCart();
    const itemsEl = document.getElementById('cart-items');
    const footerEl = document.getElementById('cart-footer');
    if (!itemsEl || !footerEl) return;

    // Replacing innerHTML would otherwise drop keyboard focus to the page.
    const active = document.activeElement;
    const focusedAction = itemsEl.contains(active) && active.dataset?.action
        ? { action: active.dataset.action, id: active.dataset.id }
        : null;
    const focusedCheckout = footerEl.contains(active);

    if (cart.length === 0) {
        itemsEl.innerHTML = '<p class="cart-empty">Your cart is empty.</p>';
        footerEl.innerHTML = '';
        if (focusedAction || focusedCheckout) document.getElementById('cart-close')?.focus();
        return;
    }

    itemsEl.innerHTML = cart.map(item => `
        <div class="cart-item">
            <img class="cart-item-img" src="${item.image}" alt="${item.name}" loading="lazy">
            <div class="cart-item-info">
                <p class="cart-item-name">${item.name}</p>
                <p class="cart-item-price">₹${item.price.toLocaleString('en-IN')}</p>
            </div>
            <div class="cart-item-controls">
                <button aria-label="Decrease quantity of ${item.name}" data-action="decrease" data-id="${item.id}">−</button>
                <span>${item.quantity}</span>
                <button aria-label="Increase quantity of ${item.name}" data-action="increase" data-id="${item.id}"${item.quantity >= MAX_CART_QUANTITY ? ' disabled' : ''}>+</button>
            </div>
            <button class="cart-item-remove" aria-label="Remove ${item.name}" data-action="remove" data-id="${item.id}">✕</button>
        </div>
    `).join('');

    footerEl.innerHTML = `
        <div class="cart-total">
            <span>Total</span>
            <span>₹${cartTotal(cart).toLocaleString('en-IN')}</span>
        </div>
        <button class="checkout-btn">Proceed to Checkout</button>
    `;

    if (focusedAction) {
        const controls = Array.from(itemsEl.querySelectorAll('button[data-action]:not([disabled])'));
        const next = controls.find(btn => btn.dataset.id === focusedAction.id && btn.dataset.action === focusedAction.action)
            || controls.find(btn => btn.dataset.id === focusedAction.id)
            || controls[0]
            || document.getElementById('cart-close');
        next?.focus();
    } else if (focusedCheckout) {
        footerEl.querySelector('.checkout-btn')?.focus();
    }
}

function openCart() {
    const sidebar = document.getElementById('cart-sidebar');
    const toggle = document.getElementById('cart-toggle');
    if (!sidebar || sidebar.classList.contains('open')) return;

    sidebar.inert = false;
    sidebar.removeAttribute('aria-hidden');
    sidebar.classList.add('open');
    document.getElementById('cart-overlay')?.classList.add('open');
    toggle?.setAttribute('aria-expanded', 'true');
    document.body.classList.add('cart-open');
    renderCartSidebar();
    document.getElementById('cart-close')?.focus();
    document.querySelectorAll('header, main, footer').forEach(el => { el.inert = true; });
}

function closeCart() {
    const sidebar = document.getElementById('cart-sidebar');
    const toggle = document.getElementById('cart-toggle');
    if (!sidebar?.classList.contains('open')) return;

    document.querySelectorAll('header, main, footer').forEach(el => { el.inert = false; });
    document.body.classList.remove('cart-open');
    toggle?.setAttribute('aria-expanded', 'false');
    // Move focus out before hiding the dialog from assistive technology.
    toggle?.focus();

    sidebar.inert = true;
    sidebar.setAttribute('aria-hidden', 'true');
    sidebar.classList.remove('open');
    document.getElementById('cart-overlay')?.classList.remove('open');
}

function handleCartKeydown(event) {
    const sidebar = document.getElementById('cart-sidebar');
    if (!sidebar?.classList.contains('open')) return;
    if (event.key === 'Escape') {
        event.preventDefault();
        closeCart();
    } else if (event.key === 'Tab') {
        const controls = Array.from(sidebar.querySelectorAll('button:not([disabled])'));
        const first = controls[0];
        const last = controls[controls.length - 1];
        if (!first) return;

        const active = document.activeElement;
        if (!controls.includes(active) || (event.shiftKey && active === first) || (!event.shiftKey && active === last)) {
            event.preventDefault();
            (event.shiftKey ? last : first).focus();
        }
    }
}

let toastTimer;
function showToast(message) {
    const toast = document.getElementById('toast');
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 2500);
}

function renderProducts() {
    const grid = document.getElementById('product-grid');
    if (!grid) return;
    grid.innerHTML = products.map(product => `
        <div class="product-card">
            <div class="product-image">
                <img src="${product.image}" alt="${product.name}" loading="lazy">
                <span class="product-tag">${product.tag}</span>
            </div>
            <div class="product-body">
                <h3>${product.name}</h3>
                <p class="product-desc">${product.description}</p>
                <div class="product-footer">
                    <span class="price">₹${product.price.toLocaleString('en-IN')}</span>
                    <button class="add-to-cart" data-id="${product.id}">Add to Cart</button>
                </div>
            </div>
        </div>
    `).join('');
}

// Other same-origin tabs can change or clear the persisted cart. Refresh
// from storage rather than trusting an event's value or writing it back.
function handleCartStorage(event) {
    if (!storageAvailable || (event.key !== 'cart' && event.key !== null)) return;
    try {
        if (event.storageArea !== localStorage) return;
    } catch {
        return;
    }
    updateCartDisplay();
    if (document.getElementById('cart-sidebar')?.classList.contains('open')) {
        renderCartSidebar();
    }
}

document.addEventListener('DOMContentLoaded', () => {
    updateCartDisplay();
    renderProducts();

    document.getElementById('product-grid')?.addEventListener('click', e => {
        const btn = e.target.closest('.add-to-cart[data-id]');
        if (btn) addToCart(Number(btn.dataset.id));
    });

    document.getElementById('cart-items')?.addEventListener('click', e => {
        const btn = e.target.closest('[data-action]');
        if (!btn) return;
        const id = Number(btn.dataset.id);
        if (btn.dataset.action === 'increase') changeQuantity(id, 1);
        else if (btn.dataset.action === 'decrease') changeQuantity(id, -1);
        else if (btn.dataset.action === 'remove') removeFromCart(id);
    });

    document.getElementById('cart-toggle')?.addEventListener('click', openCart);
    document.getElementById('cart-close')?.addEventListener('click', closeCart);
    document.getElementById('cart-overlay')?.addEventListener('click', closeCart);

    document.addEventListener('keydown', handleCartKeydown);
    window.addEventListener('storage', handleCartStorage);
});
