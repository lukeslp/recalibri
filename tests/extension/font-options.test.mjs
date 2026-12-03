import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parsePopup } from './helpers/fake-dom.mjs';
import {
  addElement, changeRadio, contentHarness, documentedFonts, firstFamily,
  fontLabel, popupHarness, popupHtml, readExtension
} from './helpers/extension-vm.mjs';

const readme = readFileSync(new URL('../../README.md', import.meta.url), 'utf8');
const readmeFonts = [...readme.matchAll(/^- (.+?) — /gm)].map(([, name]) => name);
const css = readExtension('styles.css').replace(/\/\*[\s\S]*?\*\//g, '');
const fontRules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].flatMap(([, selectorList, declarations]) => {
  const family = /\bfont-family\s*:\s*([^;]+)/.exec(declarations)?.[1].replace(/\s*!important\s*$/, '');
  return family ? selectorList.split(',').map(selector => ({ selector: selector.trim(), family })) : [];
});
const fontRadios = 'input[name="font"]';

for (const { name, preview } of documentedFonts.filter(font => font.key)) {
  test(`${name} is documented and wired through the popup, content script and stylesheet`, () => {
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

test('every font radio value has its own replacement mapping in the content script', () => {
  const { run, fontMap } = contentHarness();
  run();
  const map = fontMap();
  const radios = parsePopup(popupHtml).querySelectorAll(fontRadios);
  assert.ok(radios.length > 0);
  const missing = radios.filter(radio => !Object.hasOwn(map, radio.value) || !map[radio.value])
    .map(radio => radio.value);
  assert.deepEqual(missing, []);
});
