import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addElement, contentHarness } from './helpers/extension-vm.mjs';

const isActive = document => document.documentElement.classList.contains('recalibri-active');

function runOn(hostname, settings) {
  const harness = contentHarness({ hostname, settings });
  const paragraph = addElement(harness.document.body, 'Times New Roman');
  harness.run();
  return { ...harness, paragraph };
}

test('a fully qualified .gov hostname remains a .gov site with a trailing root dot', () => {
  // Treat the optional DNS root dot as part of the same government site's spelling.
  const hostname = new URL('https://agency.gov./').hostname;
  const { document } = runOn(hostname);
  assert.equal(isActive(document), true, hostname);
});

test('.gov scope accepts uppercase and mixed-case hostnames as supplied', () => {
  for (const hostname of ['AGENCY.GOV', 'Sub.Agency.GoV.']) {
    const { document, paragraph, observers } = runOn(hostname, { scope: 'gov' });
    assert.equal(isActive(document), true, hostname);
    assert.equal(document.documentElement.getAttribute('data-recalibri-font'), 'calibri', hostname);
    assert.deepEqual(paragraph.style.writes, [
      { name: 'font-family', value: 'Calibri, sans-serif', priority: 'important' }
    ], hostname);
    assert.equal(observers.length, 1, hostname);
  }
});

test('.gov scope rejects lookalikes and empty hostnames', () => {
  for (const hostname of ['gov.example.com', 'notgov', 'example.gov.evil.com',
    'agency.gov.evil.com', 'AGENCY.GOV.EVIL.COM.', 'agency.gov..', '']) {
    const { document, paragraph, observers } = runOn(hostname, { scope: 'gov' });
    assert.equal(isActive(document), false, hostname);
    assert.equal(document.documentElement.getAttribute('data-recalibri-font'), null, hostname);
    assert.deepEqual(paragraph.style.writes, [], hostname);
    assert.equal(observers.length, 0, hostname);
  }
});
