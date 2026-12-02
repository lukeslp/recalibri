# Chrome Web Store Submission Guide for ReCalibri

I keep the runtime packaging and listing details here for a store submission. Verify current requirements in the [Chrome Web Store publishing documentation](https://developer.chrome.com/docs/webstore/publish) before submitting.

## Prepare the package

1. Load the extension locally and complete the manual checks in [README.md](README.md).
2. Review the version and permissions in `manifest.json`.
3. Use the explicit `zip` command in [README.md](README.md) to include only runtime files and `LICENSE`.
4. Inspect the archive before uploading. Do not include store images, submission guides, test files, or development documentation.
5. Check icon dimensions. `icons/icon128.png` is 128x128, matching its manifest entry.

Keep distribution ZIPs out of Git and attach them to GitHub Releases when publishing a package.

## Prepare the listing

Use [STORE_LISTING_TEXT.md](STORE_LISTING_TEXT.md) as a draft. Capture actual screenshots of the current extension rather than submitting the existing mockups. See [store-assets/README.md](store-assets/README.md) for the observed image dimensions and intended sizes.

The extension offers three fonts: Calibri, Open Sans, and OpenDyslexic. Calibri and Open Sans use installed fonts or fallbacks. OpenDyslexic loads from jsDelivr when selected on a matching page, subject to site and network policies. The popup uses installed fonts or fallbacks.

Do not claim WCAG/Section 508 conformance, improved screen-reader behavior, or universal readability benefits without supporting evaluation.

## Describe privacy and permissions

- `storage` saves scope, font, popup theme, and popup text size in `chrome.storage.local`. Preferences are not synchronized by the extension. Existing sync-storage preferences are not migrated.
- `<all_urls>` allows content scripts to inspect computed font styles and replace matching fonts. The default scope limits replacements to `.gov` hostnames.
- The manifest also declares `activeTab`, although current font replacement uses the frame's hostname rather than that permission. Review whether it is needed before submission.
- The extension contains no analytics or browsing-history collection and does not send page content or preferences to a server.
- OpenDyslexic requests go to jsDelivr, which receives normal request information such as the IP address.
- The landing page separately loads Carlito and Open Sans from Google Fonts and OpenDyslexic from CDNFonts.

Review the store's current data-use questions and policies against this behavior before certifying declarations.

## Submit

1. Open the [Chrome Developer Dashboard](https://chrome.google.com/webstore/devconsole).
2. Register or sign in to the developer account.
3. Upload the runtime ZIP as a new item or update.
4. Complete the listing, images, privacy, permissions, and distribution fields.
5. Supply the manual test instructions from [STORE_LISTING_TEXT.md](STORE_LISTING_TEXT.md).
6. Review the package and listing before submitting for review.

For rejected packages, check that `manifest.json` parses and every referenced runtime file exists. For image issues, verify dimensions and that screenshots show the current extension. Review privacy questions against the actual storage and font-request behavior.

## License

MIT. See [LICENSE](LICENSE).
