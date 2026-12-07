import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { test } from 'node:test';
import {
  addElement, changeRadio, contentHarness, contentSource, documentedFonts, extensionRoot,
  firstFamily, fontLabel, popupHarness, popupHtml, readExtension
} from './helpers/extension-vm.mjs';
import { seededRandom } from './helpers/seeded-random.mjs';

const fontMatchingReason = "The root README describes replacing Times New Roman. content.js matches the substrings 'times' and 'serif'.";
const missingFontReason = 'The root README lists six fonts. The popup, content.js and styles.css provide Calibri, Open Sans and OpenDyslexic.';

for (const family of ['Times', 'serif', '"Helvetica Neue", sans-serif',
  '"Sometimes Sans"', '"Times New Roman Display"']) {
  test(`leaves ${family} unchanged when Times New Roman is absent`, { todo: fontMatchingReason }, () => {
    const harness = contentHarness();
    const paragraph = addElement(harness.document.body, family);
    harness.run();
    assert.deepEqual(paragraph.style.writes, []);
  });
}

test('seeded font-list property replaces only lists containing the Times New Roman family', { todo: fontMatchingReason }, () => {
  const seed = 0xf01726;
  const random = seededRandom(seed);
  const families = [
    'Times New Roman', 'Times', 'serif', 'sans-serif', 'Helvetica Neue',
    'Georgia', 'Arial', 'Sometimes Sans', 'Times New Roman Display'
  ];
  const harness = contentHarness();
  const cases = Array.from({ length: 320 }, () => {
    const input = Array.from({ length: 1 + random.integer(5) }, () => random.pick(families));
    const rendered = input.map(family => {
      const capitalization = random.pick([family, family.toUpperCase(), family.toLowerCase()]);
      const quote = random.pick(['', '"', "'"]);
      return `${quote}${capitalization}${quote}`;
    }).join(', ');
    return { input: rendered, expected: input.includes('Times New Roman'),
      element: addElement(harness.document.body, rendered) };
  });

  harness.run();
  const mismatches = cases.flatMap(({ input, expected, element }, index) => {
    const actual = element.style.writes.length > 0;
    return actual === expected ? [] : [{ index, input, actual, expected }];
  });
  assert.equal(mismatches.length, 0,
    `seed=${seed}, first failing input=${JSON.stringify(mismatches[0])}`);
});

const readme = readFileSync(new URL('../../README.md', import.meta.url), 'utf8');
const readmeFonts = [...readme.matchAll(/^- (.+?) — /gm)].map(([, name]) => name);
const css = readExtension('styles.css').replace(/\/\*[\s\S]*?\*\//g, '');
const fontRules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].flatMap(([, selectorList, declarations]) => {
  const family = /\bfont-family\s*:\s*([^;]+)/.exec(declarations)?.[1].replace(/\s*!important\s*$/, '');
  return family ? selectorList.split(',').map(selector => ({ selector: selector.trim(), family })) : [];
});
const fontRadios = 'input[name="font"]';

for (const { name, preview } of documentedFonts.filter(font => !font.key)) {
  test(`${name} is documented and wired through the popup, content script and stylesheet`, { todo: missingFontReason }, () => {
    const popup = popupHarness();
    const radios = popup.document.querySelectorAll(fontRadios).filter(radio => fontLabel(radio) === name);
    const radio = radios[0];
    if (radio) changeRadio(radio);

    const content = contentHarness({ settings: popup.storage.settings });
    const paragraph = addElement(content.document.body, '"Times New Roman"');
    content.run();
    const map = content.fontMap();
    const key = radio?.value ?? Object.keys(map).find(key => firstFamily(map[key]) === name);
    const matchingRules = fontRules.filter(({ selector, family }) => {
      const fontKey = /\[data-recalibri-font\s*=\s*['"]?([^\s'"\]]+)['"]?\]/.exec(selector)?.[1];
      return selector.includes('.recalibri-active') && fontKey
        && (key === undefined || fontKey === key) && firstFamily(family) === name;
    });

    assert.deepEqual({
      readme: readmeFonts.includes(name),
      popupOptions: radios.length,
      popupPreview: radio ? firstFamily(popup.document.body.style.fontFamily) : '',
      savedSelection: Boolean(radio && popup.storage.settings.font === key),
      contentMapping: key && Object.hasOwn(map, key) ? firstFamily(map[key]) : '',
      contentReplacement: radio ? firstFamily(paragraph.style.writes[0]?.value) : '',
      stylesheet: matchingRules.length > 0
    }, {
      readme: true, popupOptions: 1, popupPreview: preview, savedSelection: true,
      contentMapping: name, contentReplacement: name, stylesheet: true
    });
  });
}

test('font replacement rules do not unconditionally target all descendants of an active page', {
  todo: 'The root README describes replacing Times New Roman. styles.css forces the replacement font on every descendant once the page is active.'
}, () => {
  // Static selector check, since the VM does not apply the stylesheet or compute CSS cascade.
  const blanketOverrides = fontRules.filter(({ selector }) =>
    /^html\.recalibri-active(?:\[[^\]]+\])?\s+(?:>\s*)?\*$/.test(selector));
  assert.deepEqual(blanketOverrides.map(({ selector }) => selector), []);
});

const manifest = JSON.parse(readExtension('manifest.json'));

function assertLocalFile(path, base = extensionRoot) {
  const url = new URL(path, base);
  assert.equal(url.protocol, 'file:', path);
  assert.ok(url.href.startsWith(extensionRoot.href), path);
  assert.ok(statSync(url).isFile(), path);
  return url;
}

const size = 128;
test(`both manifest icon entries for ${size}px are PNGs of that size`, {
  todo: 'manifest.json declares a 128px icon in both entries. icons/icon128.png is 1024×1024.'
}, () => {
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

test('automatically loaded font URLs use a host named by root README Privacy', {
  todo: 'The root README Privacy section names Google Fonts and CDNFonts. content.js loads OpenDyslexic from cdn.jsdelivr.net.'
}, () => {
  const allowed = new Set(['fonts.googleapis.com', 'fonts.gstatic.com', 'fonts.cdnfonts.com']);
  const cssImports = /@import\s+(?:url\(\s*)?(?:"[^"]*"|'[^']*'|[^\s);]+)/gi;
  const linkHrefs = /<link\b[^>]*\shref\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi;
  const sources = [
    ['content.js', contentSource.match(/@font-face\s*\{[^{}]*\}/gi) ?? []],
    ['popup/popup.html', [...(popupHtml.match(linkHrefs) ?? []), ...(popupHtml.match(cssImports) ?? [])]],
    ['styles.css', readExtension('styles.css').match(cssImports) ?? []]
  ];
  const inventory = sources.flatMap(([file, declarations]) => declarations.flatMap(declaration =>
    [...declaration.matchAll(/(?:https?:)?\/\/[^\s"'\x60<>()]+/gi)].map(([url]) => ({ file, url }))));
  const unexpected = inventory.filter(({ url }) => !allowed.has(new URL(url, 'https://extension.invalid').hostname));
  assert.deepEqual(unexpected, [], `HTTP(S) URL inventory:\n${inventory.map(({ file, url }) =>
    `${file} ${url}`).join('\n')}`);
});

