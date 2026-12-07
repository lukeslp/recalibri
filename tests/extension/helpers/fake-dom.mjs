const voidTags = new Set(['br', 'input', 'meta']);

export class FakeEvent {
  constructor(type, { bubbles = false, key } = {}) {
    this.type = type;
    this.bubbles = bubbles;
    this.key = key;
    this.defaultPrevented = false;
  }

  preventDefault() {
    this.defaultPrevented = true;
  }
}

class EventTarget {
  listeners = new Map();

  addEventListener(type, listener) {
    const listeners = this.listeners.get(type) ?? [];
    listeners.push(listener);
    this.listeners.set(type, listeners);
  }

  dispatchEvent(event) {
    event.target = this;
    for (let node = this; node; node = event.bubbles ? node.parentElement : null) {
      event.currentTarget = node;
      for (const listener of node.listeners.get(event.type) ?? []) {
        listener.call(node, event);
      }
    }
    event.currentTarget = null;
    return !event.defaultPrevented;
  }
}

function matcher(selector) {
  if (selector === '*') return () => true;
  if (selector.startsWith('.')) {
    return element => element.classList.contains(selector.slice(1));
  }

  const parts = /^(\w+)(?:\[(\w+)="([^"]+)"\])?(:checked)?$/.exec(selector);
  if (!parts) throw new Error(`Unsupported fake DOM selector: ${selector}`);
  const [, tag, attribute, value, checked] = parts;
  return element => element.tagName === tag.toUpperCase()
    && (!attribute || element.getAttribute(attribute) === value)
    && (!checked || element.checked);
}

class Element extends EventTarget {
  nodeType = 1;
  parentElement = null;
  children = [];
  attributes = new Map();
  classes = new Set();
  computedFontFamily = 'Arial';
  text = '';
  #checked = false;

  classList = {
    add: (...names) => names.forEach(name => this.classes.add(name)),
    remove: (...names) => names.forEach(name => this.classes.delete(name)),
    contains: name => this.classes.has(name)
  };

  style = {
    writes: [],
    setProperty(name, value, priority) {
      this.writes.push({ name, value, priority });
    }
  };

  constructor(tag, document) {
    super();
    this.tagName = tag.toUpperCase();
    this.ownerDocument = document;
  }

  get id() { return this.getAttribute('id') ?? ''; }
  set id(value) { this.setAttribute('id', value); }
  get title() { return this.getAttribute('title') ?? ''; }
  set title(value) { this.setAttribute('title', value); }
  get value() { return this.getAttribute('value') ?? ''; }
  get checked() { return this.#checked; }

  set checked(value) {
    this.#checked = Boolean(value);
    const name = this.getAttribute('name');
    if (this.#checked && this.getAttribute('type') === 'radio' && name) {
      for (const radio of this.ownerDocument.querySelectorAll(`input[name="${name}"]`)) {
        if (radio !== this && radio.getAttribute('type') === 'radio') radio.#checked = false;
      }
    }
  }

  get textContent() {
    return this.text + this.children.map(child => child.textContent).join('');
  }

  set textContent(value) {
    this.text = value == null ? '' : String(value);
    this.children = [];
  }

  setAttribute(name, value) {
    if (name === 'class') {
      this.classes = new Set(String(value).split(/\s+/).filter(Boolean));
    }
    this.attributes.set(name, String(value));
  }

  getAttribute(name) {
    if (name === 'class' && (this.classes.size || this.attributes.has(name))) {
      return [...this.classes].join(' ');
    }
    return this.attributes.get(name) ?? null;
  }

  appendChild(child) {
    child.parentElement = this;
    this.children.push(child);
    return child;
  }

  *descendants() {
    for (const child of this.children) {
      if (child.nodeType !== 1) continue;
      yield child;
      yield* child.descendants();
    }
  }

  querySelectorAll(selector) { return [...this.descendants()].filter(matcher(selector)); }
  querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null; }
}

export class FakeDocument extends EventTarget {
  constructor({ body = true } = {}) {
    super();
    this.documentElement = this.createElement('html');
    this.head = this.documentElement.appendChild(this.createElement('head'));
    this.body = body ? this.documentElement.appendChild(this.createElement('body')) : null;
  }

  createElement(tag) { return new Element(tag, this); }
  createTextNode(textContent) { return { nodeType: 3, textContent }; }

  *elements() {
    yield this.documentElement;
    yield* this.documentElement.descendants();
  }

  getElementById(id) { return [...this.elements()].find(element => element.id === id) ?? null; }
  querySelectorAll(selector) { return [...this.elements()].filter(matcher(selector)); }
  querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null; }
}

// Parse the popup's explicit tags and quoted attributes. Inline CSS and scripts are raw text.
export function parsePopup(html) {
  const document = new FakeDocument({ body: false });
  const stack = [];
  const tokens = /<!--[\s\S]*?-->|<![^>]*>|<(style|script)\b([^>]*)>([\s\S]*?)<\/\1\s*>|<\/(\w+)\s*>|<(\w+)([^>]*)>|[^<]+/gi;

  for (const [token, rawTag, rawAttributes, rawText, closing, tagName, attributes] of html.matchAll(tokens)) {
    const parent = stack.at(-1);
    if (token.startsWith('<!')) continue;
    if (closing) {
      if (stack.pop()?.tagName !== closing.toUpperCase()) {
        throw new Error(`Unexpected closing tag: ${token}`);
      }
      continue;
    }

    const tag = rawTag ?? tagName;
    if (!tag) {
      if (parent) parent.appendChild(document.createTextNode(token));
      continue;
    }

    let element;
    if (tag === 'html') element = document.documentElement;
    else if (tag === 'head') element = document.head;
    else element = parent.appendChild(document.createElement(tag));

    if (tag === 'body') document.body = element;
    for (const [, name, doubleQuoted, singleQuoted] of (rawAttributes ?? attributes)
      .matchAll(/([^\s=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'))?/g)) {
      element.setAttribute(name, doubleQuoted ?? singleQuoted ?? '');
      if (name === 'checked') element.checked = true;
    }

    if (rawTag) element.textContent = rawText;
    else if (!voidTags.has(tag)) stack.push(element);
  }

  if (stack.length || !document.body) throw new Error('Incomplete popup markup');
  return document;
}
