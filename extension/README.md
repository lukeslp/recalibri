# ReCalibri

ReCalibri replaces Times New Roman with a font I choose on `.gov` sites or all supported websites. It offers Calibri, Open Sans, and OpenDyslexic.

## Features

- `.gov` sites only by default, with an option for all supported websites.
- Calibri from installed fonts, with a sans-serif fallback.
- Open Sans from installed fonts, with a system sans-serif fallback. No Open Sans download is included.
- OpenDyslexic from jsDelivr when selected on a matching page, with Comic Sans MS or sans-serif as fallbacks.
- Popup light/dark mode and adjustable popup text size.
- Saved font and scope changes apply without reloading tabs.
- New page elements are checked as they are added.

Readability preferences vary. Font replacement does not establish accessibility conformance or improve text-to-speech rendering.

## Installation

1. Open Chrome and navigate to `chrome://extensions/`.
2. Enable **Developer mode**.
3. Click **Load unpacked**.
4. Select this repository's `extension/` folder, containing `manifest.json`.
5. Pin the icon to the toolbar to change settings.

For a temporary Firefox development installation, open `about:debugging`, select **This Firefox**, then **Load Temporary Add-on**, and choose `manifest.json`. Browser compatibility needs manual verification.

## Usage

Open the popup, choose `.gov sites only` or `All websites`, and select a font. Theme and font size controls change the popup only. The popup preview uses installed fonts or fallbacks, so OpenDyslexic can look different on a web page after the CDN font loads.

## Privacy

Preferences are saved in `chrome.storage.local`; the extension does not synchronize them. Older sync-storage preferences are not migrated, so select preferences again after updating.

The extension contains no analytics or browsing-history collection. Selecting OpenDyslexic on a matching page can request fonts from jsDelivr. That service receives normal request information such as the IP address. The popup does not request remote fonts. Calibri and Open Sans require local installation or use a fallback.

The separate landing page loads Carlito and Open Sans from Google Fonts and OpenDyslexic from CDNFonts. Those requests are separate from the extension.

## Limits and troubleshooting

- The first computed family must be Times New Roman, Times, or generic serif. Other explicit families, including Arial, sans-serif, and Georgia, are left alone.
- Targeted inline `font-family: ... !important` declarations temporarily lose their priority so the replacement stylesheet can apply. Their original values and priorities return when the scope excludes the page or the elements are detached.
- Browser internal pages, store pages, and other restricted URLs cannot run normal content scripts. File URLs require browser permission.
- Site or network policies may block OpenDyslexic font requests.
- Images, PDFs, canvas text, and shadow DOM content are not changed.
- Existing elements changed only through CSS or class updates are not rechecked until settings change or the page reloads.
- Disable or remove the extension, then reload the page to restore normal page fonts.

## Development and packaging

No build step is required. From the repository root, run:

```bash
node --test extension/*.test.cjs
node --check extension/content.js
node --check extension/popup/popup.js
python3 -m http.server 8000
```

The regression checks simulate the DOM and browser storage. Open `http://localhost:8000/extension/test.html` with **All websites** selected for manual browser testing. Check all three font choices, saved selections after reopening the popup, scope restoration, and dynamically added content. These checks do not establish accessibility conformance or browser compatibility.

To make a runtime-only ZIP from the repository root:

```bash
cd extension
zip ../recalibri-extension.zip manifest.json content.js styles.css popup/popup.html popup/popup.js icons/icon16.png icons/icon48.png icons/icon128.png LICENSE
```

The archive excludes store artwork, submission guides, test files, and development documentation. ZIP files are ignored by Git; distribute packages through GitHub Releases rather than committing them to the landing page. Verify icons and capture accurate screenshots before a store submission; see [store assets](store-assets/README.md).

## License

MIT License. Copyright (c) 2025 Luke Steuber (dr.eamer.dev).

See [LICENSE](LICENSE). No font files are bundled. Calibri, Open Sans, and OpenDyslexic retain their respective licenses.

For issues or suggestions, use the repository's issue tracker or [dr.eamer.dev](https://dr.eamer.dev).
