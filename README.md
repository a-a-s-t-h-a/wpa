# The Handcrafted Collective

A university e-commerce front-end prototype for artisan goods and craft kits, built with HTML, CSS and vanilla JavaScript. It demonstrates a dynamic product catalogue, an interactive shopping cart and browser-side state persistence without requiring a backend or a build step.

## Features

- Product cards generated from a JavaScript catalogue, with images, product descriptions and INR pricing.
- Cart drawer with add, remove, and increment/decrement quantity controls; total price and item count update as the cart changes.
- Cart data persists across page reloads when localStorage is available; when storage is blocked, the cart remains usable for the current page visit.
- Shop and Our Story pages, a keyboard-accessible modal cart with labelled controls, focus restoration, Escape-key dismissal and status toast messages.
- The cart drawer excludes the background page while open; quantity and removal updates preserve usable focus.

This is an academic front-end prototype, not a live commerce service. The checkout button is a UI placeholder; there is no payment, authentication, inventory service or order processing backend.

## Run locally

No package installation is needed. Clone or download this repository, then serve the folder locally (Python 3):

```sh
git clone https://github.com/a-a-s-t-h-a/wpa.git
cd wpa
python -m http.server 8000
```

Open [http://localhost:8000](http://localhost:8000) in your browser. Stop the server with Ctrl+C.

## Project structure

| File | Responsibility |
| --- | --- |
| `index.html` | Shop layout, product grid, navigation, cart and toast containers |
| `about.html` | Our Story page and navigation |
| `style.css` | Shared visual styling and layout |
| `script.js` | Product data, cart logic, rendering and event handlers |
| `images/` | Product assets |
| `cart.test.cjs` | Dependency-free cart regression tests |
| `.github/workflows/cart-regression.yml` | GitHub Actions regression checks |

## Cart state flow

1. Product interaction requests a change by product ID.
2. Stored product IDs and quantities are validated against the local catalogue. Unknown IDs and invalid quantities are dropped, duplicate IDs are merged, and quantities are capped at 999 units per product. Names, images and prices always come from the catalogue, rather than stored data.
3. Cart changes update in-memory state and are serialized to localStorage when available; the same validated state drives the badge, cart items and total.
4. Other open tabs refresh their badges and open cart drawers when the shared cart changes or clears, retaining keyboard focus where possible. The next page load restores the stored cart where available. Malformed JSON is treated as an empty cart. If storage reads or writes fail, cart interactions continue in memory until the page is reloaded.

This validation protects the demo from malformed or tampered stored cart entries; it is not a replacement for backend validation. All data is client-side. With unavailable storage, cart changes are not guaranteed to survive navigation or a reload.

## Automated regression tests

Run from the project root with Node.js 18 or later (no dependency installation):

```sh
node --test cart.test.cjs
```

The tests execute the actual browser script in an isolated Node.js context with minimal DOM and localStorage doubles. They cover cart operations and reload, stored-state validation, duplicate and excessive quantities, canonical display fields and prices, fallback after storage failures, dialog semantics and focus management on opening, closing and cart updates, and cross-tab cart synchronization and storage fallback. These are logic and rendering regression tests, not end-to-end browser layout or assistive-technology tests; use the manual checklist below for the latter.

The [Cart regression tests workflow](https://github.com/a-a-s-t-h-a/wpa/actions/workflows/cart-regression.yml) runs the same tests and checks `script.js` syntax on Node.js 22 and 24 for pushes and pull requests targeting `main`. It can also be run manually from the Actions tab. No package installation is required. The [first hosted run](https://github.com/a-a-s-t-h-a/wpa/actions/runs/52449104078) passed.

## Manual verification checklist

- Open the shop and confirm each catalogue card is shown.
- Add one product twice; verify cart count, quantity and total.
- Change quantity and remove the product; check that the empty-cart state appears.
- Add items, reload, and confirm the cart persists when storage is enabled.
- Open the shop in two tabs. Edit the cart in one, and confirm the other tab updates its badge, open cart contents and total without a reload; verify focus remains on a usable control.
- Check navigation to Our Story and back; open/close the drawer with buttons, overlay and Escape on both pages.
- Using only the keyboard, verify closed cart controls are skipped; open the drawer, confirm focus is placed on Close, cycle through controls with Tab and Shift+Tab, then dismiss it and verify focus returns to the cart button.
- While the drawer is open, increase/decrease a quantity, remove an item and remove the final item. Confirm focus stays on an available control.
- Review mobile layout and reduced-motion behavior.

## Next improvements

- Separate cart state and rendering into modules if the prototype grows.
- Add browser-level accessibility checks alongside the automated regression CI.
- Add a real backend only if extending the prototype beyond coursework.

Portfolio maintenance (documentation, cart storage resilience, keyboard accessibility, cross-tab cart synchronization, regression tests and CI configuration) was developed with AI assistance. The original coursework and its visual design remain intact.
