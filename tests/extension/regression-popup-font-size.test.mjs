import assert from 'node:assert/strict';
import { test } from 'node:test';
import { click, popupHarness } from './helpers/extension-vm.mjs';

function sizeState(document) {
  const button = document.getElementById('fontSizeBtn');
  const sizeClasses = [...document.body.classes].filter(name => name.startsWith('font-'));
  return [sizeClasses, button.textContent, button.getAttribute('aria-label'), button.title];
}

const normal = [['font-normal'], 'A+', 'Increase font size', 'Increase font size'];
const large = [['font-large'], 'A++', 'Increase font size to maximum', 'Increase font size to maximum'];

test('an unknown stored font size renders normal and then cycles to large', () => {
  // The README describes the size control but leaves stale storage values unspecified.
  const { document, storage } = popupHarness({ fontSize: 'enormous' });
  const initial = sizeState(document);
  click(document.getElementById('fontSizeBtn'));
  assert.deepEqual({ initial, afterClick: sizeState(document), writes: storage.writes }, {
    initial: normal, afterClick: large, writes: [{ fontSize: 'large' }]
  });
});

test('other invalid stored font sizes use the normal class and accessible button action', () => {
  for (const fontSize of [null, 'toString', 'large xlarge']) {
    const { document, storage } = popupHarness({ fontSize });
    assert.deepEqual(sizeState(document), normal, String(fontSize));
    assert.deepEqual(storage.writes, [], String(fontSize));
    click(document.getElementById('fontSizeBtn'));
    assert.deepEqual(sizeState(document), large, String(fontSize));
    assert.deepEqual(storage.writes, [{ fontSize: 'large' }], String(fontSize));
  }
});
