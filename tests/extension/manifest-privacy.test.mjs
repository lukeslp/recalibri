import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { test } from 'node:test';
import { parsePopup } from './helpers/fake-dom.mjs';
import {
  contentSource, extensionRoot, popupHtml, popupSource, readExtension
} from './helpers/extension-vm.mjs';

const manifest = JSON.parse(readExtension('manifest.json'));

function assertLocalFile(path, base = extensionRoot) {
  const url = new URL(path, base);
  assert.equal(url.protocol, 'file:', path);
  assert.ok(url.href.startsWith(extensionRoot.href), path);
  assert.ok(statSync(url).isFile(), path);
  return url;
}

test('manifest is MV3 with a valid dotted version and document-start content scripts', () => {
  assert.equal(manifest.manifest_version, 3);
  assert.match(manifest.version, /^(?:0|[1-9]\d*)(?:\.(?:0|[1-9]\d*)){0,3}$/);
  const versionParts = manifest.version.split('.').map(Number);
  assert.ok(versionParts.every(part => part <= 65535) && versionParts.some(part => part > 0));

  assert.ok(manifest.content_scripts.some(entry =>
    entry.run_at === 'document_start' && entry.matches.includes('<all_urls>')
    && entry.js.includes('content.js') && entry.css.includes('styles.css')));
});

test('all manifest and popup code entry points refer to local files', () => {
  const popupUrl = assertLocalFile(manifest.action.default_popup);
  const popup = parsePopup(readFileSync(popupUrl, 'utf8'));
  const scripts = popup.querySelectorAll('script');
  assert.ok(scripts.some(script => script.getAttribute('src') === 'popup.js'));
  for (const script of scripts) {
    const src = script.getAttribute('src');
    if (src) assertLocalFile(src, popupUrl);
  }

  for (const entry of manifest.content_scripts) {
    for (const path of [...(entry.js ?? []), ...(entry.css ?? [])]) assertLocalFile(path);
  }
  for (const path of [...Object.values(manifest.icons), ...Object.values(manifest.action.default_icon)]) {
    assertLocalFile(path);
  }
});

test('installation paths distinguish the source checkout from the extracted ZIP', () => {
  const readme = readExtension('README.md');
  const checkout = /source checkout, select `([^`]+)`/.exec(readme)?.[1];
  const archive = /extracted ZIP, select `([^`]+)`/.exec(readme)?.[1];
  assert.equal(checkout, 'extension/');
  assert.equal(archive, 'times-to-calibri-extension/');
  const repositoryRoot = new URL('../', extensionRoot);
  assert.ok(statSync(new URL(`${checkout}manifest.json`, repositoryRoot)).isFile());
  const zip = readFileSync(new URL('client/public/recalibri-extension.zip', repositoryRoot));
  assert.ok(zip.includes(Buffer.from(`${archive}manifest.json`)));
  assert.match(readme, /### Project Structure\s+```\s+extension\//);
});

for (const size of [16, 48]) {
  test(`both manifest icon entries for ${size}px are PNGs of that size`, () => {
    const entries = [['icons', manifest.icons], ['action.default_icon', manifest.action.default_icon]];
    const dimensions = entries.map(([section, icons]) => {
      const path = icons?.[size];
      assert.equal(typeof path, 'string', section);
      const png = readFileSync(assertLocalFile(path));
      assert.ok(png.length >= 24, path);
      assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', path);
      assert.equal(png.readUInt32BE(8), 13, path);
      assert.equal(png.toString('ascii', 12, 16), 'IHDR', path);
      return { section, width: png.readUInt32BE(16), height: png.readUInt32BE(20) };
    });
    assert.deepEqual(dimensions, entries.map(([section]) => ({ section, width: size, height: size })));
  });
}

test('extension scripts contain no direct network APIs or remote script loaders', () => {
  const networkApi = /\b(?:fetch|XMLHttpRequest|sendBeacon|WebSocket)\b/;
  const scriptLoading = /\bcreateElement\s*\(\s*['"`]script['"`]|\b(?:import|importScripts)\s*\(\s*['"`]https?:\/\//i;
  for (const [path, source] of [['content.js', contentSource], ['popup/popup.js', popupSource]]) {
    assert.doesNotMatch(source, networkApi, path);
    assert.doesNotMatch(source, scriptLoading, path);
  }
  for (const script of parsePopup(popupHtml).querySelectorAll('script')) {
    const src = script.getAttribute('src');
    if (src) assertLocalFile(src, new URL('popup/popup.html', extensionRoot));
  }
});

function httpUrls(source) {
  return [...source.matchAll(/https?:\/\/[^\s"'\x60<>()]+/gi)].map(([url]) => url);
}

function tabNavigationUrls(handler) {
  const openTab = /\b(?:chrome\.tabs\.create\s*\(\s*\{\s*url\s*:|window\.open\s*\()\s*(['"`])(https?:\/\/[^\s"'\x60<>()]+)\1/gi;
  return [...handler.matchAll(openTab)].map(([, , url]) => url);
}

test('popup HTTP(S) URLs are user-initiated navigation and no extension code loads scripts or links dynamically', () => {
  const popup = parsePopup(popupHtml);
  const links = popup.querySelectorAll('a').flatMap(link => httpUrls(link.getAttribute('href') ?? ''));
  const handlers = [...popup.elements()].flatMap(element =>
    [...element.attributes].filter(([name]) => name.startsWith('on')));
  const inlineNavigation = handlers.filter(([name]) => name === 'onclick' || name === 'onauxclick')
    .flatMap(([, handler]) => tabNavigationUrls(handler));
  const inlineScripts = popup.querySelectorAll('script').map(script => script.textContent).join('\n');
  const clickHandler = /\.addEventListener\s*\(\s*(['"])(?:click|auxclick)\1\s*,\s*(?:function\s*\([^)]*\)|(?:\([^)]*\)|\w+)\s*=>)\s*\{([\s\S]*?)\}\s*\)/g;
  const clickNavigation = source => [...source.matchAll(clickHandler)]
    .flatMap(([, , handler]) => tabNavigationUrls(handler));
  assert.deepEqual(httpUrls(popupHtml).sort(),
    [...links, ...inlineNavigation, ...clickNavigation(inlineScripts)].sort(), 'popup/popup.html');
  assert.deepEqual(httpUrls(popupSource).sort(), clickNavigation(popupSource).sort(), 'popup/popup.js');

  const networkApi = /\b(?:fetch|XMLHttpRequest|sendBeacon|WebSocket|importScripts)\b/;
  const dynamicElements = /\bcreateElement(?:NS)?\s*\(\s*(?:['"`][^'"`]*['"`]\s*,\s*)?['"`](?:script|link)['"`]|<(?:script|link)\b/i;
  const inlineCode = [inlineScripts, ...handlers.map(([, handler]) => handler)].join('\n');
  for (const [path, source] of [['content.js', contentSource], ['popup/popup.js', popupSource],
    ['popup/popup.html', popupHtml]]) {
    assert.doesNotMatch(source, networkApi, path);
    assert.doesNotMatch(path === 'popup/popup.html' ? inlineCode : source, dynamicElements, path);
  }
});
