import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FakeDocument } from './helpers/fake-dom.mjs';
import { addElement, contentHarness, firstFamily } from './helpers/extension-vm.mjs';
import { seededRandom } from './helpers/seeded-random.mjs';

const isActive = document => document.documentElement.classList.contains('recalibri-active');

function runOn(hostname, settings) {
  const harness = contentHarness({ hostname, settings });
  const paragraph = addElement(harness.document.body, 'Times New Roman');
  harness.run();
  return { ...harness, paragraph };
}

test('content defaults to .gov scope and Calibri and marks the document root', () => {
  const { document, paragraph, storage } = runOn('agency.gov');
  assert.deepEqual(storage.reads, [['scope', 'font']]);
  assert.equal(isActive(document), true);
  assert.equal(document.documentElement.getAttribute('data-recalibri-font'), 'calibri');
  assert.deepEqual(paragraph.style.writes, [
    { name: 'font-family', value: 'Calibri, sans-serif', priority: 'important' }
  ]);
});

test('scope uses the final hostname label, and URL parsing lowercases uppercase .GOV', () => {
  for (const [input, expected] of [
    ['agency.gov', true], ['sub.agency.gov', true], ['agency.GOV', true],
    ['gov.example.com', false], ['notgov', false], ['example.gov.evil.com', false],
    ['agency.com.', false]
  ]) {
    const hostname = new URL(`https://${input}/`).hostname;
    const { document, paragraph, observers } = runOn(hostname);
    assert.equal(isActive(document), expected, input);
    if (!expected) {
      assert.equal(document.documentElement.getAttribute('data-recalibri-font'), null, input);
      assert.deepEqual(paragraph.style.writes, [], input);
      assert.equal(observers.length, 0, input);
    }
  }
});

test('global scope works on any hostname and an unrecognized scope is inactive', () => {
  for (const hostname of ['agency.gov', 'example.org', 'localhost', '127.0.0.1', '']) {
    assert.equal(isActive(runOn(hostname, { scope: 'global' }).document), true, hostname);
  }
  for (const hostname of ['agency.gov', 'example.org']) {
    const { document, observers } = runOn(hostname, { scope: 'unrecognized' });
    assert.equal(isActive(document), false, hostname);
    assert.equal(observers.length, 0, hostname);
  }
});

test('seeded hostname property matches scope against the final DNS label', () => {
  const seed = 0x7ac01;
  const random = seededRandom(seed);
  const mismatches = [];
  for (let index = 0; index < 320; index++) {
    const labels = Array.from({ length: 1 + random.integer(3) }, () => {
      return random.pick(['gov', 'notgov', `site-${random.integer(10_000)}`]);
    });
    const suffix = random.pick(['gov', 'GOV', 'com', 'org', 'notgov', 'example']);
    const input = [...labels, suffix].join('.');
    const hostname = new URL(`https://${input}/`).hostname;
    const scope = random.pick([undefined, 'gov', 'global', 'unknown']);
    const expected = scope === 'global'
      || ((scope === undefined || scope === 'gov') && suffix.toLowerCase() === 'gov');
    const actual = isActive(runOn(hostname, { scope }).document);
    if (actual !== expected) mismatches.push({ index, input, scope: scope ?? '(default)', actual, expected });
  }
  assert.equal(mismatches.length, 0,
    `seed=${seed}, first failing input=${JSON.stringify(mismatches[0])}`);
});

test('a stored font selects its replacement and is exposed on the document root', () => {
  const { document, paragraph } = runOn('example.net', { scope: 'global', font: 'opensans' });
  assert.equal(document.documentElement.getAttribute('data-recalibri-font'), 'opensans');
  assert.equal(firstFamily(paragraph.style.writes[0]?.value), 'Open Sans');
  assert.equal(paragraph.style.writes[0]?.priority, 'important');
});

test('an unknown stored font uses the Calibri replacement', () => {
  // Characterize the current fallback for unrecognized storage values, which the README does not specify.
  const { document, paragraph } = runOn('agency.gov', { font: 'unrecognized' });
  assert.equal(firstFamily(paragraph.style.writes[0]?.value), 'Calibri');
  assert.equal(document.documentElement.getAttribute('data-recalibri-font'), 'unrecognized');
});

test('OpenDyslexic font-face injection is idempotent and limited to active OpenDyslexic pages', () => {
  const inactive = runOn('example.net', { font: 'opendyslexic' });
  assert.equal(inactive.document.head.querySelector('style'), null);
  for (const font of ['calibri', 'opensans']) {
    const { document } = runOn('agency.gov', { font });
    assert.equal(document.head.querySelector('style'), null, font);
  }

  const { document } = runOn('agency.gov', { font: 'opendyslexic' });
  const style = document.head.querySelector('style');
  assert.ok(style);
  assert.match(style.textContent, /@font-face\s*\{\s*font-family:\s*['"]OpenDyslexic['"]/);
  // A fresh script context can encounter the stylesheet left in the same document.
  contentHarness({ document, settings: { font: 'opendyslexic' } }).run();
  assert.deepEqual(document.head.querySelectorAll('style'), [style]);
});

test('replaces the document root and descendants that list Times New Roman, regardless of case', () => {
  const harness = contentHarness();
  const { document } = harness;
  document.documentElement.computedFontFamily = 'Times New Roman';
  const paragraph = addElement(document.body, '"tImEs NeW rOmAn", Times, serif');
  const fallback = addElement(paragraph, "Georgia, 'Times New Roman', serif");
  harness.run();
  for (const element of [document.documentElement, paragraph, fallback]) {
    assert.deepEqual(element.style.writes, [
      { name: 'font-family', value: 'Calibri, sans-serif', priority: 'important' }
    ]);
  }
});

for (const family of ['Georgia', 'Arial']) {
  test(`leaves ${family} unchanged when Times New Roman is absent`, () => {
    const harness = contentHarness();
    const paragraph = addElement(harness.document.body, family);
    harness.run();
    assert.deepEqual(paragraph.style.writes, []);
  });
}

for (const body of [true, false]) {
  test(`observes ${body ? 'body' : 'documentElement at document_start'} and styles only added elements`, () => {
    const document = new FakeDocument({ body });
    const { observers, styleReads, run } = contentHarness({ document });
    const target = document.body ?? document.documentElement;
    run();
    assert.equal(observers.length, 1);
    assert.deepEqual(observers[0].observations, [{ target, options: { childList: true, subtree: true } }]);

    const added = addElement(target, 'Times New Roman');
    const nested = addElement(added, '"Times New Roman", serif');
    const other = addElement(target, 'Georgia');
    const text = target.appendChild(document.createTextNode('Times New Roman'));
    assert.deepEqual(added.style.writes, []);

    const preMutationReads = styleReads.length;
    observers[0].deliver({ addedNodes: [text, added] }, { addedNodes: [other] });
    assert.deepEqual(styleReads.slice(preMutationReads), [added, nested, other]);
    for (const element of [added, nested]) {
      assert.deepEqual(element.style.writes, [
        { name: 'font-family', value: 'Calibri, sans-serif', priority: 'important' }
      ]);
    }
    assert.deepEqual(other.style.writes, []);
  });
}
