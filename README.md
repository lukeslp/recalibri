# ReCalibri

ReCalibri is a browser extension that replaces Times New Roman with a font I choose on `.gov` sites or all supported websites. This repository also contains its React landing page.

![ReCalibri extension popup](screenshot.png)

[Download ReCalibri](https://dr.eamer.dev/downloads/recalibri)

## What it does

The extension targets text whose first computed font family is Times New Roman, Times, or generic serif. It leaves explicit choices such as Arial, sans-serif, and Georgia alone.

**Font options:**

- Calibri uses the installed font, or a sans-serif fallback.
- Open Sans uses the installed font, or a system sans-serif fallback. The extension does not download Open Sans.
- OpenDyslexic loads from jsDelivr when selected on a matching page, with Comic Sans MS or sans-serif as fallbacks.

The popup offers `.gov` only (default) or all websites, light/dark mode, and adjustable popup text size. Font and scope changes apply to open pages without reloading tabs. Added page elements are checked with a MutationObserver.

## Install

**Chrome (unpacked):**

1. Go to `chrome://extensions/`.
2. Enable Developer mode.
3. Click **Load unpacked** and select the `extension/` folder.

**Firefox (temporary development installation):**

1. Go to `about:debugging`.
2. Click **This Firefox**, then **Load Temporary Add-on**.
3. Select `extension/manifest.json`.

Browser compatibility needs manual verification. Chrome internal pages, store pages, and other restricted URLs do not allow normal extension content scripts. File URLs require permission in the browser's extension settings. Disable or remove the extension, then reload the page to restore normal page fonts.

## Development

The landing page uses the commands defined in `package.json`:

```bash
pnpm install
pnpm dev          # Vite development server
pnpm check        # TypeScript check
pnpm build        # landing page and Express server in dist/
pnpm start        # serve the production build
```

Installing dependencies requires access to a package registry or a populated local cache. The extension is plain JavaScript and needs no build step.

```bash
node --test extension/*.test.cjs
node --check extension/content.js
node --check extension/popup/popup.js
```

The offline regression checks use a simulated DOM and browser storage. For browser testing, serve the existing fixture from the repository root:

```bash
python3 -m http.server 8000
```

Open `http://localhost:8000/extension/test.html`, select **All websites**, and test the original, unchanged, and dynamic text examples. Switch all three fonts, reopen the popup to check saved selections, and switch to `.gov` only to check restoration. These checks do not establish accessibility conformance or cross-browser compatibility.

## Project structure

```text
client/          React landing page (Vite, TypeScript, Tailwind)
extension/       Manifest V3 extension and offline regression checks
server/          Express server for the landing page production build
```

See [extension instructions](extension/README.md) for runtime packaging.

## Privacy and limits

Preferences use `chrome.storage.local` and are not synchronized by the extension. Existing settings in sync storage are not read or migrated; select preferences again after updating from a sync-storage version.

The extension contains no analytics or browsing-history collection. Selecting OpenDyslexic can send font requests to jsDelivr, which receives normal request information such as the IP address. Site or network policies can block these requests. The popup uses installed fonts or fallbacks without fetching fonts.

The landing page separately requests Carlito and Open Sans from Google Fonts and OpenDyslexic from CDNFonts when the page loads. Its Calibri preview uses Carlito, so the preview can differ from the installed extension.

Font replacement does not change PDFs, images, canvas text, or shadow DOM content. Existing elements that only change CSS or classes are not rechecked until settings change or the page reloads. A font preference does not establish screen-reader support or WCAG/Section 508 conformance.

## License

MIT. See [LICENSE](LICENSE) and the extension's [LICENSE](extension/LICENSE).

The landing page uses third-party UI components from the shadcn/ui and Radix ecosystem and packages listed in `package.json`; their licenses still apply. Font files are not bundled. Calibri, Open Sans, Carlito, and OpenDyslexic remain subject to their respective licenses.
