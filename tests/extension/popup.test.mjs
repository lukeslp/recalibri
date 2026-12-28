import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FakeEvent, parsePopup } from './helpers/fake-dom.mjs';
import {
  changeRadio, click, documentedFonts, firstFamily, fontLabel, popupHarness, popupHtml
} from './helpers/extension-vm.mjs';
import { seededRandom } from './helpers/seeded-random.mjs';

const scopeRadios = 'input[name="scope"]';
const fontRadios = 'input[name="font"]';
const radioByValue = (document, selector, value) =>
  document.querySelectorAll(selector).find(radio => radio.value === value);

function selection(document, selector) {
  return document.querySelectorAll(selector).map(radio => ({
    value: radio.value,
    checked: radio.checked,
    selected: radio.parentElement.classList.contains('selected')
  }));
}

function assertSelection(document, selector, value) {
  const radios = selection(document, selector);
  assert.equal(radios.filter(radio => radio.checked).length, 1, selector);
  assert.equal(radios.filter(radio => radio.selected).length, 1, selector);
  assert.deepEqual(radios.find(radio => radio.value === value), { value, checked: true, selected: true });
}

function themeState(document) {
  const button = document.getElementById('themeToggle');
  return [document.documentElement.getAttribute('data-theme'), button.textContent,
    button.getAttribute('aria-label'), button.title];
}

function sizeState(document) {
  const button = document.getElementById('fontSizeBtn');
  const sizeClasses = [...document.body.classes].filter(name => name.startsWith('font-'));
  return [sizeClasses, button.textContent, button.getAttribute('aria-label'), button.title];
}

const light = ['light', '🌙', 'Switch to dark mode', 'Switch to dark mode'];
const dark = ['dark', '☀️', 'Switch to light mode', 'Switch to light mode'];
const normal = [['font-normal'], 'A+', 'Increase font size', 'Increase font size'];
const large = [['font-large'], 'A++', 'Increase font size to maximum', 'Increase font size to maximum'];
const xlarge = [['font-xlarge'], 'A', 'Reset font size to normal', 'Reset font size to normal'];

test('popup loads its default settings without writing them to storage', () => {
  const { document, storage } = popupHarness();
  assert.deepEqual(storage.reads, [['scope', 'font', 'theme', 'fontSize']]);
  assert.deepEqual(storage.writes, []);
  assertSelection(document, scopeRadios, 'gov');
  assertSelection(document, fontRadios, 'calibri');
  assert.equal(firstFamily(document.body.style.fontFamily), 'Calibri');
  assert.deepEqual(themeState(document), light);
  assert.deepEqual(sizeState(document), normal);
});

test('popup restores saved global scope, dark theme and maximum font size', () => {
  const { document, storage } = popupHarness({ scope: 'global', theme: 'dark', fontSize: 'xlarge' });
  assertSelection(document, scopeRadios, 'global');
  assert.deepEqual(themeState(document), dark);
  assert.deepEqual(sizeState(document), xlarge);
  assert.deepEqual(storage.writes, []);
});

for (const { key, name, preview } of documentedFonts.filter(font => font.key === 'calibri')) {
  test(`popup restores saved ${name} selection and preview`, () => {
    const { document, storage } = popupHarness({ font: key });
    const radios = selection(document, fontRadios);
    assert.deepEqual({
      checked: radios.filter(radio => radio.checked).map(radio => radio.value),
      selected: radios.filter(radio => radio.selected).map(radio => radio.value),
      preview: firstFamily(document.body.style.fontFamily),
      writes: storage.writes
    }, { checked: [key], selected: [key], preview, writes: [] });
  });
}

test('changing a scope radio and clicking a font label saves the selection and provides live status', () => {
  const { document, storage } = popupHarness();
  changeRadio(radioByValue(document, scopeRadios, 'global'));
  assertSelection(document, scopeRadios, 'global');

  const openSans = radioByValue(document, fontRadios, 'opensans');
  click(openSans.parentElement.querySelector('.option-label'));
  assertSelection(document, fontRadios, 'opensans');
  assert.equal(firstFamily(document.body.style.fontFamily), 'Open Sans');
  assert.deepEqual(storage.writes, [
    { scope: 'global', font: 'calibri' }, { scope: 'global', font: 'opensans' }
  ]);

  const status = document.getElementById('status');
  assert.equal(status.classList.contains('show'), true);
  assert.equal(status.getAttribute('role'), 'status');
  assert.equal(status.getAttribute('aria-live'), 'polite');
});

test('a failed settings write shows an error without reloading, then a successful retry clears it', () => {
  const { document, storage, chrome } = popupHarness({ scope: 'gov', font: 'calibri' });
  const queries = [];
  const reloads = [];
  chrome.tabs.query = (query, callback) => {
    queries.push(query);
    callback([{ id: 1, url: 'https://example.gov/' }]);
  };
  chrome.tabs.reload = id => reloads.push(id);
  const save = storage.sync.set;
  storage.sync.set = (_, callback) => {
    chrome.runtime.lastError = { message: 'Storage quota exceeded' };
    try {
      callback();
    } finally {
      delete chrome.runtime.lastError;
    }
  };

  changeRadio(radioByValue(document, scopeRadios, 'global'));
  const status = document.getElementById('status');
  assert.equal(status.textContent, 'Could not save settings. Please try again.');
  assert.equal(status.classList.contains('show'), true);
  assert.deepEqual(storage.settings, { scope: 'gov', font: 'calibri' });
  assert.deepEqual(queries, []);
  assert.deepEqual(reloads, []);

  storage.sync.set = save;
  changeRadio(radioByValue(document, fontRadios, 'opensans'));
  assert.equal(status.textContent, '✓ Settings saved!');
  assert.equal(status.classList.contains('show'), true);
  assert.deepEqual(storage.settings, { scope: 'global', font: 'opensans' });
  assert.equal(queries.length, 1);
  assert.deepEqual(reloads, [1]);
});

test('light-theme footer links have sufficient contrast on the popup background', () => {
  const footerRule = /\s\.footer a\s*\{([^}]+)\}/.exec(popupHtml)?.[1];
  const rootRule = /:root\s*\{([^}]+)\}/.exec(popupHtml)?.[1];
  const color = /\bcolor:\s*(#[\da-f]{6})\s*;/i.exec(footerRule)?.[1];
  const background = /--bg-primary:\s*(#[\da-f]{6})\s*;/i.exec(rootRule)?.[1];
  assert.equal(color?.toUpperCase(), '#2E7D32');
  assert.equal(background?.toLowerCase(), '#ffffff');
  const luminance = hex => hex.slice(1).match(/../g).map(channel => {
    const value = parseInt(channel, 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  }).reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
  const contrast = (luminance(background) + 0.05) / (luminance(color) + 0.05);
  assert.ok(contrast >= 4.5, `Contrast: ${contrast.toFixed(2)}:1`);
  assert.equal(contrast.toFixed(2), '5.13');
  assert.match(popupHtml, /\[data-theme="dark"\] \.footer a\s*\{\s*color:\s*var\(--accent-color\);\s*\}/);
});

test('theme toggle persists both directions and updates the accessible action', () => {
  const { document, storage } = popupHarness();
  const button = document.getElementById('themeToggle');
  click(button);
  assert.deepEqual(themeState(document), dark);
  click(button);
  assert.deepEqual(themeState(document), light);
  assert.deepEqual(storage.writes, [{ theme: 'dark' }, { theme: 'light' }]);
});

test('font size button cycles normal, large, xlarge, then normal with accessible actions', () => {
  const { document, storage } = popupHarness();
  const button = document.getElementById('fontSizeBtn');
  assert.deepEqual(sizeState(document), normal);
  for (const expected of [large, xlarge, normal]) {
    click(button);
    assert.deepEqual(sizeState(document), expected);
  }
  assert.deepEqual(storage.writes, [{ fontSize: 'large' }, { fontSize: 'xlarge' }, { fontSize: 'normal' }]);
});

function assertNativeControl(element) {
  assert.equal(element.getAttribute('disabled'), null, element.id);
  assert.equal(element.getAttribute('hidden'), null, element.id);
  assert.ok(Number(element.getAttribute('tabindex')) >= 0, element.id);
}

function useKey(element, key, nativeAction) {
  // Model the change/click delivered by the browser after a keyboard default action.
  // The fake DOM supplies no native focus movement or keyboard defaults.
  assert.equal(element.dispatchEvent(new FakeEvent('keydown', { key, bubbles: true })), true);
  assert.equal(element.dispatchEvent(new FakeEvent('keyup', { key, bubbles: true })), true);
  nativeAction(element);
}

test('popup handles native radio changes after Space and arrow-key selection', () => {
  const { document, storage } = popupHarness();
  const global = radioByValue(document, scopeRadios, 'global');
  const gov = radioByValue(document, scopeRadios, 'gov');
  const openSans = radioByValue(document, fontRadios, 'opensans');
  for (const radio of [global, gov, openSans]) {
    assert.equal(radio.tagName, 'INPUT');
    assert.equal(radio.getAttribute('type'), 'radio');
    assertNativeControl(radio);
  }

  useKey(global, ' ', changeRadio);
  assertSelection(document, scopeRadios, 'global');
  useKey(gov, 'ArrowLeft', changeRadio);
  useKey(openSans, 'ArrowDown', changeRadio);
  assertSelection(document, scopeRadios, 'gov');
  assertSelection(document, fontRadios, 'opensans');
  assert.deepEqual(storage.writes, [
    { scope: 'global', font: 'calibri' }, { scope: 'gov', font: 'calibri' },
    { scope: 'gov', font: 'opensans' }
  ]);
});

test('popup handles native button clicks after Enter and Space activation', () => {
  const { document, storage } = popupHarness();
  for (const id of ['themeToggle', 'fontSizeBtn']) {
    const button = document.getElementById(id);
    assert.equal(button.tagName, 'BUTTON', id);
    assertNativeControl(button);
    for (const key of ['Enter', ' ']) useKey(button, key, click);
  }
  assert.deepEqual(themeState(document), light);
  assert.deepEqual(sizeState(document), xlarge);
  assert.deepEqual(storage.writes, [
    { theme: 'dark' }, { theme: 'light' }, { fontSize: 'large' }, { fontSize: 'xlarge' }
  ]);
});

test('each popup radio in the HTML has a nonempty accessible label', () => {
  const document = parsePopup(popupHtml);
  const radios = document.querySelectorAll('input[type="radio"]');
  assert.ok(radios.some(radio => radio.getAttribute('name') === 'scope'));
  assert.ok(radios.some(radio => radio.getAttribute('name') === 'font'));
  for (const radio of radios) {
    const labelledBy = radio.getAttribute('aria-labelledby')?.trim().split(/\s+/) ?? [];
    const referencedName = labelledBy.map(id => document.getElementById(id)?.textContent ?? '').join(' ');
    const explicitLabel = radio.id
      && document.querySelectorAll(`label[for="${radio.id}"]`).some(label => label.textContent.trim());
    let ancestor = radio.parentElement;
    while (ancestor && ancestor.tagName !== 'LABEL') ancestor = ancestor.parentElement;
    const wrappingLabel = ancestor && (!ancestor.getAttribute('for') || ancestor.getAttribute('for') === radio.id)
      && ancestor.textContent.trim();
    assert.ok(referencedName.trim() || radio.getAttribute('aria-label')?.trim()
      || explicitLabel || wrappingLabel, radio.id);
    assertNativeControl(radio);
  }
});

test('seeded popup interaction sequences keep persisted preferences valid', () => {
  const seed = 0x50a0f26;
  const random = seededRandom(seed);
  const fontSizes = ['normal', 'large', 'xlarge'];
  const scopes = ['gov', 'global'];
  const offeredRadios = parsePopup(popupHtml).querySelectorAll(fontRadios);
  const offered = offeredRadios.map(radio => radio.value);
  const fonts = offeredRadios.filter(radio => documentedFonts.some(font => font.name === fontLabel(radio)))
    .map(radio => radio.value);
  const mismatches = [];
  for (let index = 0; index < 320; index++) {
    const initial = { scope: random.pick(scopes), font: 'calibri',
      theme: random.pick(['light', 'dark']), fontSize: random.pick(fontSizes) };
    const expected = { ...initial };
    const { document, storage } = popupHarness(initial);
    const actions = Array.from({ length: 1 + random.integer(16) }, () => {
      const kind = random.pick(['scope', 'font', 'fontSize', 'theme']);
      const values = kind === 'scope' ? scopes : kind === 'font' ? offered : null;
      if (!values) return { kind };
      return { kind, value: random.pick(values), via: random.pick(['change', 'label click']) };
    });

    for (const [step, { kind, value, via }] of actions.entries()) {
      if (kind === 'scope' || kind === 'font') {
        expected[kind] = value;
        const radio = radioByValue(document, kind === 'scope' ? scopeRadios : fontRadios, value);
        if (via === 'change') changeRadio(radio);
        else click(radio.parentElement);
      } else if (kind === 'fontSize') {
        expected.fontSize = fontSizes[(fontSizes.indexOf(expected.fontSize) + 1) % fontSizes.length];
        click(document.getElementById('fontSizeBtn'));
      } else {
        expected.theme = expected.theme === 'light' ? 'dark' : 'light';
        click(document.getElementById('themeToggle'));
      }

      const actual = storage.settings;
      if (!scopes.includes(actual.scope) || !fonts.includes(actual.font) || !fontSizes.includes(actual.fontSize)
        || Object.keys(actual).length !== Object.keys(expected).length
        || Object.keys(expected).some(key => actual[key] !== expected[key])) {
        mismatches.push({ index, step, initial, actions: actions.slice(0, step + 1),
          actual: { ...actual }, expected: { ...expected } });
        break;
      }
    }
  }
  assert.equal(mismatches.length, 0,
    `seed=${seed}, first failing input=${JSON.stringify(mismatches[0])}`);
});
