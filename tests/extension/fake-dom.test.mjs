import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FakeDocument, FakeEvent, parsePopup } from './helpers/fake-dom.mjs';

test('fake popup parser preserves radio groups, nested labels, attributes and button text', () => {
  const document = parsePopup(`
    <!DOCTYPE html><html lang="en"><head><style>input { color: red; }</style></head>
    <body class="font-normal">
      <label class="radio-option selected" id="first">
        <input type="radio" name="font" value="a" checked><span>Font A</span>
      </label>
      <label class="radio-option" id="second">
        <input type="radio" name="font" value="b"><span>Font B</span>
      </label>
      <button id="size" aria-label='Change size'>A+</button>
      <script src="popup.js"></script>
    </body></html>`);
  const [first, second] = document.querySelectorAll('input[name="font"]');
  assert.equal(document.getElementById('first'), first.parentElement);
  assert.equal(first.parentElement.querySelector('span').textContent, 'Font A');
  assert.equal(first.parentElement.querySelector('input[type="radio"]'), first);
  assert.equal(document.querySelector('input[name="font"]:checked'), first);
  second.checked = true;
  assert.equal(document.querySelector('input[name="font"]:checked'), second);
  assert.equal(first.checked, false);
  assert.equal(second.value, 'b');
  assert.deepEqual(document.querySelectorAll('.radio-option'), [first.parentElement, second.parentElement]);
  const button = document.getElementById('size');
  assert.equal(button.getAttribute('aria-label'), 'Change size');
  assert.equal(button.textContent, 'A+');
  assert.equal(document.head.querySelector('style').textContent, 'input { color: red; }');
  assert.equal(document.querySelector('script').getAttribute('src'), 'popup.js');
});

test('fake DOM records declarations, handles live classes and finds attached elements', () => {
  const document = new FakeDocument({ body: false });
  assert.equal(document.body, null);
  const style = document.createElement('style');
  style.id = 'injected';
  style.textContent = '@font-face {}';
  assert.equal(document.getElementById(style.id), null);
  document.head.appendChild(style);
  document.head.appendChild(document.createTextNode('text'));
  assert.equal(document.getElementById(style.id), style);
  assert.deepEqual(document.head.querySelectorAll('*'), [style]);
  assert.equal(style.textContent, '@font-face {}');

  style.setAttribute('class', 'one two');
  style.classList.remove('one', 'two');
  style.classList.add('three');
  assert.equal(style.getAttribute('class'), 'three');
  assert.equal(style.classList.contains('three'), true);

  style.style.setProperty('font-family', 'Calibri, sans-serif', 'important');
  assert.deepEqual(style.style.writes, [
    { name: 'font-family', value: 'Calibri, sans-serif', priority: 'important' }
  ]);
});

test('fake events bind the listener and preserve the original target during bubbling', () => {
  const document = new FakeDocument();
  const input = document.body.appendChild(document.createElement('input'));
  const calls = [];
  for (const node of [input, document.body]) {
    node.addEventListener('change', function (event) {
      calls.push([this, event.currentTarget, event.target]);
    });
  }
  input.dispatchEvent(new FakeEvent('change'));
  input.dispatchEvent(new FakeEvent('change', { bubbles: true }));
  assert.deepEqual(calls, [
    [input, input, input], [input, input, input], [document.body, document.body, input]
  ]);
});
