import assert from 'node:assert/strict';
import { test } from 'node:test';
import { documentedFonts, firstFamily, popupHarness } from './helpers/extension-vm.mjs';

const fontRadios = 'input[name="font"]';

function selection(document, selector) {
  return document.querySelectorAll(selector).map(radio => ({
    value: radio.value,
    checked: radio.checked,
    selected: radio.parentElement.classList.contains('selected')
  }));
}

for (const { key, name, preview } of documentedFonts.filter(font => font.key && font.key !== 'calibri')) {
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

test('saved fonts select the native radio and its label and apply the full preview', () => {
  for (const [key, radioId, preview] of [
    ['calibri', 'fontCalibri', 'Calibri, sans-serif'],
    ['opensans', 'fontOpenSans', '"Open Sans", sans-serif'],
    ['opendyslexic', 'fontOpenDyslexic', '"Comic Sans MS", sans-serif']
  ]) {
    const { document } = popupHarness({ font: key });
    const radio = document.getElementById(radioId);
    const option = document.getElementById(`option-${key}`);
    assert.ok(radio, radioId);
    assert.equal(radio.getAttribute('type'), 'radio', key);
    assert.equal(document.querySelector(`${fontRadios}:checked`), radio, key);
    assert.equal(radio.parentElement, option, key);
    assert.equal(option.classList.contains('selected'), true, key);
    assert.equal(document.body.style.fontFamily, preview, key);
  }
});
