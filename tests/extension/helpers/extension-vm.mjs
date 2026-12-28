import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { FakeDocument, FakeEvent, parsePopup } from './fake-dom.mjs';

export const extensionRoot = new URL('../../../extension/', import.meta.url);
export const readExtension = path => readFileSync(new URL(path, extensionRoot), 'utf8');
export const contentSource = readExtension('content.js');
export const popupSource = readExtension('popup/popup.js');
export const popupHtml = readExtension('popup/popup.html');

export const documentedFonts = [
  { key: 'calibri', name: 'Calibri', preview: 'Calibri' },
  { name: 'Aptos', preview: 'Aptos' },
  { key: 'opensans', name: 'Open Sans', preview: 'Open Sans' },
  { name: 'Lexend', preview: 'Lexend' },
  { name: 'Atkinson Hyperlegible', preview: 'Atkinson Hyperlegible' },
  // The preview function documents a fallback when OpenDyslexic is unavailable.
  { key: 'opendyslexic', name: 'OpenDyslexic', preview: 'Comic Sans MS' }
];

function storageStub(initialSettings) {
  const settings = { ...initialSettings };
  const reads = [];
  const writes = [];
  const sync = {
    get(keys, callback) {
      reads.push(Array.from(keys));
      callback(Object.fromEntries(Array.from(keys)
        .filter(key => Object.hasOwn(settings, key))
        .map(key => [key, settings[key]])));
    },
    set(update, callback) {
      writes.push({ ...update });
      Object.assign(settings, update);
      callback?.();
    }
  };
  return { settings, reads, writes, sync };
}

export function contentHarness({
  hostname = 'example.gov', settings, document = new FakeDocument()
} = {}) {
  const storage = storageStub(settings);
  const observers = [];
  const styleReads = [];
  class MutationObserver {
    constructor(onMutations) {
      this.onMutations = onMutations;
      this.observations = [];
      observers.push(this);
    }

    observe(target, options) {
      this.observations.push({ target, options: { ...options } });
    }

    deliver(...mutations) {
      this.onMutations(mutations);
    }
  }

  const window = {
    location: { hostname },
    getComputedStyle(element) {
      styleReads.push(element);
      return { fontFamily: element.computedFontFamily };
    }
  };

  const context = vm.createContext({ chrome: { storage }, document, window, MutationObserver });
  return {
    document, observers, styleReads, storage,
    run: () => vm.runInContext(contentSource, context, { filename: 'extension/content.js' }),
    fontMap: () => vm.runInContext('fontMap', context)
  };
}

export function popupHarness(settings) {
  const document = parsePopup(popupHtml);
  const storage = storageStub(settings);
  const chrome = { storage, runtime: {}, tabs: { query: (_, callback) => callback([]) } };
  const context = vm.createContext({
    document,
    Event: FakeEvent,
    chrome,
    setTimeout() {} // The status timeout has no effect on the settings under test.
  });
  vm.runInContext(popupSource, context, { filename: 'extension/popup/popup.js' });
  document.dispatchEvent(new FakeEvent('DOMContentLoaded'));
  return { document, storage, chrome };
}

export function addElement(parent, fontFamily) {
  const element = parent.appendChild(parent.ownerDocument.createElement('p'));
  element.computedFontFamily = fontFamily;
  return element;
}

export function changeRadio(radio) {
  radio.checked = true;
  radio.dispatchEvent(new FakeEvent('change', { bubbles: true }));
}

export function fontLabel(radio) {
  return radio.parentElement.querySelector('.option-label')?.textContent.trim();
}

export function click(element) {
  element.dispatchEvent(new FakeEvent('click', { bubbles: true }));
}

export function firstFamily(fontFamily = '') {
  return fontFamily.split(',')[0].trim().replace(/^(['"])(.*)\1$/, '$2');
}
