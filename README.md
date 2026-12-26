# The Handcrafted Collective

A university e-commerce front-end prototype for artisan goods and craft kits, built with HTML, CSS and vanilla JavaScript. It demonstrates a dynamic product catalogue, an interactive shopping cart and browser-side state persistence without requiring a backend or a build step.

## Features

- Product cards generated from a JavaScript catalogue, with images, product descriptions and INR pricing.
- Cart drawer with add, remove, and increment/decrement quantity controls; total price and item count update as the cart changes.
- Cart data persists across page reloads when localStorage is available; when storage is blocked, the cart remains usable for the current page visit.
- Shop and Our Story pages, accessible labels on interactive controls, Escape-key cart dismissal and status toast messages.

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

## Cart state flow

1. Product interaction requests a change by product ID.
2. Stored product IDs and quantities are validated against the local catalogue. Unknown IDs and invalid quantities are dropped, duplicate IDs are merged, and quantities are capped at 999 units per product. Names, images and prices always come from the catalogue, rather than stored data.
3. Cart changes update in-memory state and are serialized to localStorage when available; the same validated state drives the badge, cart items and total.
4. The next page load restores the stored cart where available. Malformed JSON is treated as an empty cart. If storage reads or writes fail, cart interactions continue in memory until the page is reloaded.

This validation protects the demo from malformed or tampered stored cart entries; it is not a replacement for backend validation. All data is client-side. With unavailable storage, cart changes are not guaranteed to survive navigation or a reload.

## Automated regression tests

Run from the project root with Node.js 18 or later (no dependency installation):

```sh
node --test cart.test.cjs
```

The tests execute the actual browser script in an isolated Node.js context with minimal DOM and localStorage doubles. They cover cart operations and reload, stored-state validation, duplicate and excessive quantities, canonical display fields and prices, and fallback after storage read and write failures. These are logic and rendering regression tests, not end-to-end browser layout or accessibility tests; use the manual checklist below for the latter.

## Manual verification checklist

- Open the shop and confirm each catalogue card is shown.
- Add one product twice; verify cart count, quantity and total.
- Change quantity and remove the product; check that the empty-cart state appears.
- Add items, reload, and confirm the cart persists when storage is enabled.
- Check navigation to Our Story and back; open/close the drawer with buttons, overlay and Escape.
- Review mobile layout and keyboard access.

## Next improvements

- Separate cart state and rendering into modules if the prototype grows.
- Improve keyboard focus management in the cart drawer and add a CI check.
- Add a real backend only if extending the prototype beyond coursework.

Portfolio maintenance (documentation, cart storage resilience and regression tests) was developed with AI assistance. The original coursework and its visual design remain intact.
