# Chrome Web Store Listing Text for ReCalibri

## Extension name

ReCalibri

## Short description

Replace Times New Roman with Calibri, Open Sans, or OpenDyslexic on .gov sites or all supported websites.

## Detailed description

I made ReCalibri to offer a choice of fonts when a page uses Times New Roman, Times, or generic serif.

- Choose .gov sites only (default) or all supported websites.
- Choose Calibri, Open Sans, or OpenDyslexic.
- Switch the popup between light and dark mode and adjust its text size.
- Font and scope changes apply without reloading tabs.
- New page elements are checked as they are added.

Calibri and Open Sans use installed fonts or sans-serif fallbacks. OpenDyslexic loads from jsDelivr when selected on a matching page; site or network policies may block it. The popup preview uses installed fonts or fallbacks.

Restricted browser pages, images, PDFs, canvas text, and shadow DOM content are not changed. Changes made only to an existing element's CSS or classes are not rechecked until settings change or the page reloads. Font preferences vary; this extension does not claim WCAG/Section 508 conformance or improved text-to-speech support.

## Single purpose

Replace Times New Roman, Times, or generic serif with a selected font on supported websites.

## Permissions and privacy declarations

**Storage:** Saves scope, font, popup theme, and popup text size in `chrome.storage.local`. Preferences are not synchronized by the extension. Older sync-storage preferences are not read or migrated.

**Active tab:** The manifest currently declares `activeTab`; current font replacement uses content scripts and each frame's hostname rather than this permission. Review whether it is needed before submission.

**Host permissions (`<all_urls>`):** Allow content scripts to read computed font styles and change font styling on supported pages. The `.gov` preference controls where replacements apply.

The extension contains no analytics or browsing-history collection. It does not send page content or preferences to a server. Selecting OpenDyslexic can request font files from jsDelivr, which receives normal request information such as the IP address. The popup does not load remote fonts.

The landing page separately loads Carlito and Open Sans from Google Fonts and OpenDyslexic from CDNFonts. Those requests are separate from the extension.

Use these implementation details to complete the store's current privacy questions; review each declaration before submitting.

## Test instructions

1. Load the extension and select **All websites**.
2. Serve `test.html` using the command in [README.md](README.md).
3. Check that Times New Roman examples change and Arial/sans-serif and Georgia examples do not.
4. Try all three fonts and reopen the popup to check saved selections.
5. Switch to `.gov sites only` and check that the non-.gov test page returns to its original fonts without reloading.
6. Add dynamic text and check it in global mode.
7. Check popup theme, text size, keyboard operation, and labels manually.
8. Check a supported `.gov` page for the default scope.

## Screenshots

Capture the current popup, a real before/after comparison, and a supported `.gov` page. Existing store images are mockups with incorrect dimensions; they are not ready for submission. See [store-assets/README.md](store-assets/README.md).

## Support and license

[dr.eamer.dev](https://dr.eamer.dev)

MIT. See [LICENSE](LICENSE).
