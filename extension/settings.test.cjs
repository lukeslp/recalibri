const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8');

function classList() {
  const values = new Set();
  return {
    add: value => values.add(value),
    remove: value => values.delete(value),
    contains: value => values.has(value),
    toggle(value, enabled) {
      if (enabled) values.add(value);
      else values.delete(value);
    },
  };
}

function contentFixture(hostname, initialSettings, readyState = 'complete') {
  const nodes = [];
  function element(family, parent = null) {
    const attributes = new Map();
    const properties = new Map();
    const node = {
      family, parent, attributes, nodeType: 1, isConnected: true,
      style: {
        getPropertyValue: name => properties.get(name)?.value || '',
        getPropertyPriority: name => properties.get(name)?.priority || '',
        setProperty(name, value, priority = '') { properties.set(name, { value, priority }); },
      },
      classList: classList(),
      setAttribute: (key, value) => attributes.set(key, value),
      removeAttribute: key => attributes.delete(key),
      querySelectorAll: () => nodes.filter(candidate => {
        for (let ancestor = candidate.parent; ancestor; ancestor = ancestor.parent) {
          if (ancestor === node) return true;
        }
        return false;
      }),
      appendChild(child) { nodes.push(child); },
    };
    nodes.push(node);
    return node;
  }
  const root = element('serif');
  const body = element(null, root);
  const times = element('"Times New Roman", Times, serif', body);
  const inherited = element(null, times);
  const arial = element('Arial, sans-serif', times);
  const sans = element('sans-serif', body);
  const georgia = element('Georgia, serif', body);
  const otherTimes = element('Times Extra, serif', body);
  const alias = element('Times, serif', body);
  const inlineTimes = element(null, body);
  inlineTimes.style.setProperty('font-family', '"Times New Roman", serif', 'important');
  const inlineArial = element(null, body);
  inlineArial.style.setProperty('font-family', 'Arial, sans-serif', 'important');
  const scripts = [];
  let observer;
  let onChanged;
  let onReady;
  // Model the relevant author cascade: inline important beats stylesheet
  // important, which beats a normal inline declaration. Read the real rules.
  const replacementRules = new Map([...read('styles.css').matchAll(
    /data-recalibri-font="([^"]+)"[^{}]*\{\s*font-family:\s*([^;]+);/g
  )].map(([, font, declaration]) => [font, {
    family: declaration.replace(/\s*!important$/, '').split(',')[0].replaceAll('"', '').trim(),
    important: declaration.endsWith('!important'),
  }]));
  function computedFamily(node) {
    const inlineFamily = node.style.getPropertyValue('font-family');
    if (inlineFamily && node.style.getPropertyPriority('font-family') === 'important') return inlineFamily;
    if (node.attributes.has('data-recalibri-target') && root.classList.contains('recalibri-active')) {
      const rule = replacementRules.get(root.attributes.get('data-recalibri-font'));
      if (rule && (rule.important || !inlineFamily)) return rule.family;
    }
    return inlineFamily || node.family || (node.parent ? computedFamily(node.parent) : 'serif');
  }
  const context = {
    document: {
      readyState,
      addEventListener(event, callback) { if (event === 'DOMContentLoaded') onReady = callback; },
      documentElement: root,
      head: null, // document_start can precede the head element.
      getElementById: id => scripts.find(style => style.id === id),
      createElement() {
        const style = { remove() { scripts.splice(scripts.indexOf(style), 1); } };
        scripts.push(style);
        return style;
      },
    },
    window: { location: { hostname }, getComputedStyle: el => ({ fontFamily: computedFamily(el) }) },
    chrome: { storage: {
      local: { get(keys, callback) { callback(initialSettings); } },
      onChanged: { addListener(callback) { onChanged = callback; } },
    } },
    MutationObserver: class {
      constructor(callback) { this.callback = callback; observer = this; }
      observe() { this.observing = true; }
      disconnect() { this.observing = false; }
    },
  };
  vm.runInNewContext(read('content.js'), context);
  return {
    root, body, times, inherited, arial, sans, georgia, otherTimes, alias, inlineTimes, inlineArial,
    scripts, observer, element, computedFamily,
    change: (changes, area = 'local') => onChanged(changes, area),
    domReady() { context.document.readyState = 'interactive'; onReady(); },
  };
}

test('initial targeting waits for page styles instead of overriding an unstyled root', () => {
  const f = contentFixture('example.gov', {}, 'loading');
  assert.equal(f.root.attributes.has('data-recalibri-target'), false);
  f.root.family = 'Arial, sans-serif';
  f.change({ font: { newValue: 'opensans' } });
  assert.equal(f.times.attributes.has('data-recalibri-target'), false);
  f.domReady();
  assert.equal(f.computedFamily(f.root), 'Arial, sans-serif');
  assert.equal(f.computedFamily(f.times), 'Open Sans');
});

test('stylesheet overrides inline important Times for all fonts and restores its declaration', () => {
  const f = contentFixture('example.com', {});
  const original = f.inlineTimes.style.getPropertyValue('font-family');
  for (const [font, family] of [['calibri', 'Calibri'], ['opensans', 'Open Sans'], ['opendyslexic', 'OpenDyslexic']]) {
    f.change({ scope: { newValue: 'global' }, font: { newValue: font } });
    assert.equal(f.computedFamily(f.inlineTimes), family);
    assert.equal(f.inlineTimes.style.getPropertyPriority('font-family'), '');
    assert.equal(f.computedFamily(f.inlineArial), 'Arial, sans-serif');
    assert.equal(f.inlineArial.style.getPropertyPriority('font-family'), 'important');
  }
  f.change({ scope: { newValue: 'gov' } });
  assert.equal(f.computedFamily(f.inlineTimes), original);
  assert.equal(f.inlineTimes.style.getPropertyValue('font-family'), original);
  assert.equal(f.inlineTimes.style.getPropertyPriority('font-family'), 'important');
  assert.equal(f.inlineTimes.attributes.has('data-recalibri-target'), false);
  assert.equal(f.times.style.getPropertyValue('font-family'), '');
  f.change({ scope: { newValue: 'global' } });
  assert.equal(f.computedFamily(f.inlineTimes), 'OpenDyslexic');
});

test('detached targets regain their original inline important declaration', () => {
  const f = contentFixture('example.gov', {});
  f.inlineTimes.isConnected = false;
  f.observer.callback([{ addedNodes: [] }]);
  assert.equal(f.inlineTimes.style.getPropertyValue('font-family'), '"Times New Roman", serif');
  assert.equal(f.inlineTimes.style.getPropertyPriority('font-family'), 'important');
  assert.equal(f.inlineTimes.attributes.has('data-recalibri-target'), false);
});

test('font replacement preserves explicit sans-serif and unrelated serif fonts', () => {
  const f = contentFixture('example.gov', {});
  assert.equal(f.computedFamily(f.times), 'Calibri');
  assert.equal(f.computedFamily(f.inherited), 'Calibri');
  assert.equal(f.computedFamily(f.alias), 'Calibri');
  assert.equal(f.computedFamily(f.arial), 'Arial, sans-serif');
  assert.equal(f.computedFamily(f.sans), 'sans-serif');
  assert.equal(f.computedFamily(f.georgia), 'Georgia, serif');
  assert.equal(f.computedFamily(f.otherTimes), 'Times Extra, serif');
  const css = read('styles.css');
  for (const rule of css.split('}').filter(rule => rule.includes('{'))) {
    const selectors = rule.slice(0, rule.indexOf('{')).replace(/\/\*[\s\S]*?\*\//g, '');
    for (const selector of selectors.split(',')) {
      assert.ok(selector.trim().endsWith('[data-recalibri-target]'));
      assert.ok(!selector.includes('*'));
    }
  }
});

test('font and scope changes update and restore open pages without reloading', () => {
  const f = contentFixture('example.com', {});
  assert.equal(f.computedFamily(f.times), '"Times New Roman", Times, serif');
  f.change({ scope: { newValue: 'global' }, font: { newValue: 'opensans' } });
  assert.equal(f.computedFamily(f.times), 'Open Sans');
  f.change({ font: { newValue: 'opendyslexic' } });
  assert.equal(f.computedFamily(f.times), 'OpenDyslexic');
  assert.equal(f.scripts.length, 1);
  f.change({ scope: { newValue: 'gov' } });
  assert.equal(f.computedFamily(f.times), '"Times New Roman", Times, serif');
  assert.equal(f.computedFamily(f.inherited), '"Times New Roman", Times, serif');
  assert.equal(f.times.attributes.has('data-recalibri-target'), false);
  assert.equal(f.observer.observing, false);
  assert.equal(f.scripts.length, 0);
});

test('only local scope and font changes affect content', () => {
  const f = contentFixture('example.com', {});
  f.change({ scope: { newValue: 'global' } }, 'sync');
  f.change({ theme: { newValue: 'dark' } });
  assert.equal(f.observer.observing, false);
  f.change({ scope: { newValue: 'global' } });
  assert.equal(f.computedFamily(f.times), 'Calibri');
  f.change({ font: { newValue: 'unknown' } });
  assert.equal(f.computedFamily(f.times), 'Calibri');
  f.change({ scope: {} });
  assert.equal(f.observer.observing, false);
  const lookalike = contentFixture('example.gov.evil.test', {});
  assert.equal(lookalike.observer.observing, false);
});

test('dynamically added content is checked and detached targets are cleared', () => {
  const f = contentFixture('example.gov', {});
  const added = f.element('Times, serif', f.body);
  const addedArial = f.element('Arial, sans-serif', added);
  f.observer.callback([{ addedNodes: [added] }]);
  assert.equal(f.computedFamily(added), 'Calibri');
  assert.equal(f.computedFamily(addedArial), 'Arial, sans-serif');
  added.isConnected = false;
  f.observer.callback([{ addedNodes: [] }]);
  assert.equal(added.attributes.has('data-recalibri-target'), false);
});

function popupFixture(font) {
  const html = read('popup/popup.html');
  const elements = new Map();
  const radios = [];
  let ready;
  const saved = [];
  for (const match of html.matchAll(/<[^>]+\bid="([^"]+)"[^>]*>/g)) {
    const tag = match[0];
    const attributes = new Map();
    const node = {
      id: match[1], checked: false, classList: classList(), style: {}, listeners: {},
      value: tag.match(/\bvalue="([^"]+)"/)?.[1],
      name: tag.match(/\bname="([^"]+)"/)?.[1],
      addEventListener(event, callback) { this.listeners[event] = callback; },
      setAttribute: (key, value) => attributes.set(key, value),
    };
    if (node.name) {
      node.parentElement = { id: 'option-' + node.value, classList: classList() };
      radios.push(node);
    }
    elements.set(node.id, node);
  }
  for (const radio of radios) radio.parentElement = elements.get('option-' + radio.value);
  const document = {
    body: { style: {}, classList: classList() },
    documentElement: { setAttribute() {} },
    getElementById: id => elements.get(id),
    addEventListener(event, callback) { if (event === 'DOMContentLoaded') ready = callback; },
    querySelectorAll(selector) {
      if (selector === '.radio-option') return [];
      const name = selector.match(/name="([^"]+)"/)[1];
      return radios.filter(radio => radio.name === name);
    },
    querySelector(selector) {
      return this.querySelectorAll(selector).find(radio => radio.checked);
    },
  };
  vm.runInNewContext(read('popup/popup.js'), {
    document, setTimeout() {},
    chrome: {
      storage: { local: {
        get(keys, callback) { callback({ font, scope: 'global', theme: 'dark', fontSize: 'large' }); },
        set(settings, callback) { saved.push(settings); callback(); },
      } },
      tabs: { query() { assert.fail('Saving preferences must not query or reload tabs'); } },
    },
  });
  ready();
  return { elements, document, saved };
}

for (const [font, id] of [['calibri', 'fontCalibri'], ['opensans', 'fontOpenSans'], ['opendyslexic', 'fontOpenDyslexic']]) {
  test(`popup restores and saves ${font} using the actual HTML radio ID`, () => {
    const f = popupFixture(font);
    assert.equal(f.elements.get(id).checked, true);
    assert.equal(f.elements.get('option-' + font).classList.contains('selected'), true);
    assert.equal(f.elements.get('global').checked, true);
    assert.equal(f.document.body.classList.contains('font-large'), true);
    f.elements.get(id).listeners.change.call(f.elements.get(id));
    assert.equal(f.saved.length, 1);
    assert.equal(f.saved[0].font, font);
    assert.equal(f.saved[0].scope, 'global');
  });
}

test('popup falls back to Calibri for an unknown saved font', () => {
  assert.equal(popupFixture('unknown').elements.get('fontCalibri').checked, true);
});
