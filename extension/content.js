/**
 * ReCalibri - Chrome Extension
 * License: MIT
 */

const targetedElements = new Set();
const originalInlineFonts = new WeakMap();
let settings = { scope: 'gov', font: 'calibri' };
let active = false;

function restoreTarget(element) {
  element.removeAttribute('data-recalibri-target');
  const original = originalInlineFonts.get(element);
  if (original) {
    element.style.setProperty('font-family', original.value, original.priority);
    originalInlineFonts.delete(element);
  }
}

// Read each original font before changing any ancestor's inherited font.
function applyFontOverride(element) {
  const candidates = [element, ...element.querySelectorAll('*')];
  const targets = candidates.filter(el => {
    const firstFamily = window.getComputedStyle(el).fontFamily
      .split(',')[0].trim().replace(/^["']|["']$/g, '').toLowerCase();
    return ['times new roman', 'times', 'serif'].includes(firstFamily);
  });
  targets.forEach(el => {
    // Inline important wins over the stylesheet. Lower only its priority
    // while targeted, then restore the original declaration when released.
    if (!targetedElements.has(el) && el.style.getPropertyPriority('font-family') === 'important') {
      const value = el.style.getPropertyValue('font-family');
      originalInlineFonts.set(el, { value, priority: 'important' });
      el.style.setProperty('font-family', value);
    }
    el.setAttribute('data-recalibri-target', '');
    targetedElements.add(el);
  });
}

function updateSettings() {
  // Wait for the page's initial styles before inspecting computed fonts.
  if (document.readyState === 'loading') return;
  observer.disconnect();
  targetedElements.forEach(restoreTarget);
  targetedElements.clear();

  active = settings.scope === 'global' ||
    (settings.scope === 'gov' && window.location.hostname.endsWith('.gov'));
  document.documentElement.classList.toggle('recalibri-active', active);
  document.documentElement.removeAttribute('data-recalibri-font');

  if (active) {
    const font = ['calibri', 'opensans', 'opendyslexic'].includes(settings.font)
      ? settings.font : 'calibri';
    document.documentElement.setAttribute('data-recalibri-font', font);
    if (font === 'opendyslexic') injectOpenDyslexicFont();
    applyFontOverride(document.documentElement);
    observer.observe(document.documentElement, { childList: true, subtree: true });
  }
  if (!active || settings.font !== 'opendyslexic') {
    document.getElementById('recalibri-opendyslexic-font')?.remove();
  }
}

const observer = new MutationObserver(mutations => {
  // Drop detached nodes so long-lived pages do not retain removed content.
  targetedElements.forEach(el => {
    if (!el.isConnected) {
      restoreTarget(el);
      targetedElements.delete(el);
    }
  });
  mutations.forEach(mutation => {
    mutation.addedNodes.forEach(node => {
      if (node.nodeType === 1 && node.isConnected) applyFontOverride(node);
    });
  });
});

// Every injected frame reacts to relevant preference changes without reloading tabs.
chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== 'local' || (!changes.scope && !changes.font)) return;
  if (changes.scope) settings.scope = changes.scope.newValue || 'gov';
  if (changes.font) settings.font = changes.font.newValue || 'calibri';
  updateSettings();
});

document.addEventListener('DOMContentLoaded', updateSettings, { once: true });

chrome.storage.local.get(['scope', 'font'], result => {
  settings = { scope: result.scope || 'gov', font: result.font || 'calibri' };
  updateSettings();
});

// Function to inject OpenDyslexic font
function injectOpenDyslexicFont() {
  if (document.getElementById('recalibri-opendyslexic-font')) {
    return; // Already injected
  }
  
  const style = document.createElement('style');
  style.id = 'recalibri-opendyslexic-font';
  style.textContent = `
    @font-face {
      font-family: 'OpenDyslexic';
      src: url('https://cdn.jsdelivr.net/npm/opendyslexic@3.0.0/fonts/OpenDyslexic-Regular.woff2') format('woff2'),
           url('https://cdn.jsdelivr.net/npm/opendyslexic@3.0.0/fonts/OpenDyslexic-Regular.woff') format('woff');
      font-weight: normal;
      font-style: normal;
      font-display: swap;
    }
    @font-face {
      font-family: 'OpenDyslexic';
      src: url('https://cdn.jsdelivr.net/npm/opendyslexic@3.0.0/fonts/OpenDyslexic-Bold.woff2') format('woff2'),
           url('https://cdn.jsdelivr.net/npm/opendyslexic@3.0.0/fonts/OpenDyslexic-Bold.woff') format('woff');
      font-weight: bold;
      font-style: normal;
      font-display: swap;
    }
    @font-face {
      font-family: 'OpenDyslexic';
      src: url('https://cdn.jsdelivr.net/npm/opendyslexic@3.0.0/fonts/OpenDyslexic-Italic.woff2') format('woff2'),
           url('https://cdn.jsdelivr.net/npm/opendyslexic@3.0.0/fonts/OpenDyslexic-Italic.woff') format('woff');
      font-weight: normal;
      font-style: italic;
      font-display: swap;
    }
  `;
  (document.head || document.documentElement).appendChild(style);
}
