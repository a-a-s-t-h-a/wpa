# The Handcrafted Collective

A university e-commerce front-end prototype for artisan goods and craft kits, built with HTML, CSS and vanilla JavaScript. It demonstrates a dynamic product catalogue, an interactive shopping cart and browser-side state persistence without requiring a backend or a build step.

## Features

- Product cards generated from a JavaScript catalogue, with images, product descriptions and INR pricing.
- Cart drawer with add, remove, and increment/decrement quantity controls; total price and item count update as the cart changes.
- Cart data persists across page reloads using the browser's localStorage.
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

## Cart state flow

1. Product interaction requests a change by product ID.
2. Cart logic updates an array of product items and quantities.
3. State is serialized to localStorage; count, cart items and calculated total are displayed.
4. The next page load restores the stored cart where available.

## Manual verification checklist

- Open the shop and confirm each catalogue card is shown.
- Add one product twice; verify cart count, quantity and total.
- Change quantity and remove the product; check that the empty-cart state appears.
- Add items, reload, and confirm the cart persists.
- Check navigation to Our Story and back; open/close the drawer with buttons, overlay and Escape.
- Review mobile layout and keyboard access.

## Next improvements

- Validate loaded cart entries against the catalogue and handle unavailable browser storage gracefully.
- Separate pure cart functions into a testable module and add automated tests.
- Improve keyboard focus management in the cart drawer and add a CI check.
- Add a real backend only if extending the prototype beyond coursework.

Documentation updated with AI assistance to make the existing project easier to review and run.
