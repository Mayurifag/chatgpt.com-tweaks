const LOG_PREFIX = '[chatgpt.com-tweaks]';
const SCRIPT_VERSION = '0.1.0';
const HISTORY_PATCHED_KEY = '__chatgptTweaksHistoryPatched';
const COMPOSER_TARGET_SELECTOR = '#prompt-textarea, textarea, [contenteditable="true"]';
const COMPOSER_SELECTORS = [
  '#prompt-textarea',
  '[data-testid="composer-input"] textarea',
  '[data-testid="composer-input"] [contenteditable="true"]',
  '[data-testid*="composer" i] textarea',
  '[data-testid*="composer" i] [contenteditable="true"]',
  'textarea[aria-label*="message" i]',
  '[contenteditable="true"][aria-label*="message" i]',
  'textarea[aria-label*="prompt" i]',
  '[contenteditable="true"][aria-label*="prompt" i]',
  'textarea[aria-label*="ask" i]',
  '[contenteditable="true"][aria-label*="ask" i]',
  'form textarea[placeholder]',
  'form [contenteditable="true"]',
];
const SEND_BUTTON_SELECTOR = [
  '[data-testid="send-button"]',
  'button[aria-label*="send" i]',
  'button[type="submit"]',
].join(',');

let protectedComposer;
let protectedParent;
let protectedNextSibling;
let protectedHadFocus = false;
let lastText = '';
let scanTimer;
let reattachTimer;
let lastMissingLogAt = 0;
let lastDetachedLogAt = 0;
let lastReplacementLogAt = 0;
let lastContentPreserveLogAt = 0;
let allowContentMutationUntil = 0;

function log(message, detail) {
  if (detail === undefined) {
    console.info(LOG_PREFIX, message);
  } else {
    console.info(LOG_PREFIX, message, detail);
  }
}

function normalizeText(text) {
  return text.replace(/\u200b/g, '').replace(/\u00a0/g, ' ');
}

function isBlank(text) {
  return normalizeText(text).trim().length === 0;
}

function isVisible(element) {
  if (!element.isConnected) return false;
  if (!element.getClientRects().length) return false;

  const style = getComputedStyle(element);
  return style.display !== 'none' && style.visibility !== 'hidden';
}

function isTextbox(element) {
  return (
    element instanceof HTMLTextAreaElement ||
    element instanceof HTMLInputElement ||
    element.isContentEditable
  );
}

function isComposerCandidate(element) {
  if (!isTextbox(element)) return false;
  if (!isVisible(element)) return false;
  if (element.closest('[data-message-author-role]')) return false;
  if (element.matches('#prompt-textarea')) return true;
  if (element.closest('[data-testid*="composer" i], [class*="composer" i]')) return true;

  const label = [
    element.getAttribute('aria-label'),
    element.getAttribute('placeholder'),
    element.getAttribute('data-placeholder'),
  ]
    .filter(Boolean)
    .join(' ');

  return /message|prompt|ask/i.test(label);
}

function findComposer() {
  for (const selector of COMPOSER_SELECTORS) {
    for (const element of document.querySelectorAll(selector)) {
      if (isComposerCandidate(element)) return element;
    }
  }

  return null;
}

function composerFromTarget(target) {
  const element = target instanceof Element ? target : target?.parentElement;
  if (!element) return null;

  if (protectedComposer?.contains(element) && isComposerCandidate(protectedComposer)) {
    return protectedComposer;
  }

  const composer = element.closest(COMPOSER_TARGET_SELECTOR);
  if (composer && isComposerCandidate(composer)) return composer;

  return null;
}

function getComposerText(composer) {
  if (composer instanceof HTMLTextAreaElement || composer instanceof HTMLInputElement) {
    return composer.value;
  }

  return (composer.innerText || composer.textContent || '').replace(/\n$/g, '');
}

function getNodeText(node) {
  if (node instanceof HTMLElement) return node.innerText || node.textContent || '';

  return node.textContent || '';
}

function textIncludes(haystack, needle) {
  const normalizedNeedle = normalizeText(needle).trim();
  if (!normalizedNeedle) return false;

  return normalizeText(haystack).includes(normalizedNeedle);
}

function allowComposerContentMutation() {
  allowContentMutationUntil = Date.now() + 400;
}

function beforeInputMayRemoveContent(event) {
  const inputType = event.inputType || '';
  if (inputType.startsWith('delete')) return true;
  if (inputType === 'historyUndo' || inputType === 'historyRedo') return true;

  for (const range of event.getTargetRanges?.() || []) {
    if (!range.collapsed) return true;
  }

  return false;
}

function describeElement(element) {
  return {
    tag: element.tagName.toLowerCase(),
    id: element.id || undefined,
    role: element.getAttribute('role') || undefined,
    testid: element.getAttribute('data-testid') || undefined,
    ariaLabel: element.getAttribute('aria-label') || undefined,
    placeholder:
      element.getAttribute('placeholder') || element.getAttribute('data-placeholder') || undefined,
    contentEditable: element.isContentEditable || undefined,
  };
}

function rememberComposerPosition() {
  if (!protectedComposer?.isConnected) return;

  protectedParent = protectedComposer.parentNode;
  protectedNextSibling = protectedComposer.nextSibling;
}

function composerHasFocus(composer) {
  return composer === document.activeElement || composer.contains(document.activeElement);
}

function updateProtectedText(reason) {
  if (!protectedComposer?.isConnected) return;

  const text = getComposerText(protectedComposer);
  protectedHadFocus = composerHasFocus(protectedComposer);
  rememberComposerPosition();

  if (text === lastText) return;

  lastText = text;
  log('protected composer text changed', { chars: text.length, reason });
}

function shouldKeepProtectedComposer() {
  if (!protectedComposer) return false;
  if (protectedComposer.isConnected) updateProtectedText('protection check');

  return protectedHadFocus || !isBlank(lastText);
}

function protectComposer(composer, reason) {
  if (shouldIgnoreReplacementComposer(composer, reason)) return;

  if (composer !== protectedComposer) {
    protectedComposer = composer;
    protectedParent = composer.parentNode;
    protectedNextSibling = composer.nextSibling;
    protectedHadFocus = composerHasFocus(composer);
    lastText = getComposerText(composer);

    log('composer element protected', {
      reason,
      element: describeElement(composer),
      chars: lastText.length,
      focused: protectedHadFocus,
      url: location.href,
    });

    return;
  }

  updateProtectedText(reason);
}

function shouldIgnoreReplacementComposer(composer, reason) {
  if (!protectedComposer || composer === protectedComposer) return false;
  if (!shouldKeepProtectedComposer()) return false;

  if (!protectedComposer.isConnected) {
    scheduleReattach(reason);
  } else if (composerHasFocus(composer)) {
    protectedComposer.focus({ preventScroll: true });
  }

  if (Date.now() - lastReplacementLogAt > 500) {
    log('ignored replacement composer while preserving original', {
      reason,
      original: describeElement(protectedComposer),
      replacement: describeElement(composer),
      chars: lastText.length,
    });
    lastReplacementLogAt = Date.now();
  }

  return true;
}

function releaseProtection(reason) {
  if (!protectedComposer) return;

  log('composer protection released', {
    reason,
    chars: lastText.length,
    connected: protectedComposer.isConnected,
  });

  protectedComposer = undefined;
  protectedParent = undefined;
  protectedNextSibling = undefined;
  protectedHadFocus = false;
  lastText = '';
}

function reattachBeforeKnownSibling() {
  if (!protectedParent?.isConnected) return false;

  if (protectedNextSibling?.parentNode === protectedParent) {
    protectedParent.insertBefore(protectedComposer, protectedNextSibling);
  } else {
    protectedParent.append(protectedComposer);
  }

  rememberComposerPosition();
  return true;
}

function attemptReattach(reason) {
  reattachTimer = undefined;

  if (!protectedComposer) return;

  if (protectedComposer.isConnected) {
    rememberComposerPosition();
    return;
  }

  if (!shouldKeepProtectedComposer()) {
    releaseProtection(`detached while inactive (${reason})`);
    return;
  }

  if (reattachBeforeKnownSibling()) {
    log('reattached original composer element to previous parent', {
      reason,
      chars: lastText.length,
    });
    return;
  }

  if (Date.now() - lastDetachedLogAt > 1000) {
    log('composer element detached; waiting for safe reattach target', {
      reason,
      chars: lastText.length,
    });
    lastDetachedLogAt = Date.now();
  }

  scheduleReattach(`retry after ${reason}`);
}

function scheduleReattach(reason) {
  if (reattachTimer) return;
  reattachTimer = setTimeout(() => attemptReattach(reason), 25);
}

function scan(reason) {
  scanTimer = undefined;

  if (protectedComposer?.isConnected) {
    updateProtectedText(reason);
  } else if (protectedComposer) {
    scheduleReattach(reason);
  }

  const composer = findComposer();
  if (composer) {
    if (composer !== protectedComposer) {
      log('composer detected', {
        reason,
        element: describeElement(composer),
        chars: getComposerText(composer).length,
        url: location.href,
      });
    }

    if (composerHasFocus(composer) || !isBlank(getComposerText(composer))) {
      protectComposer(composer, reason);
    }

    return;
  }

  if (Date.now() - lastMissingLogAt > 2000) {
    log('composer not found yet', { reason, readyState: document.readyState, url: location.href });
    lastMissingLogAt = Date.now();
  }
}

function scheduleScan(reason) {
  if (scanTimer) return;
  scanTimer = setTimeout(() => scan(reason), 50);
}

function mutationContainsProtectedComposer(mutation) {
  for (const node of mutation.removedNodes) {
    if (node === protectedComposer) return true;
    if (node instanceof Element && node.contains(protectedComposer)) return true;
  }

  return false;
}

function mutationTargetsProtectedComposerContent(mutation) {
  return protectedComposer?.isConnected && protectedComposer.contains(mutation.target);
}

function preserveRemovedComposerContent(mutations) {
  if (!protectedComposer?.isConnected) return false;
  if (!protectedHadFocus && isBlank(lastText)) return false;
  if (Date.now() < allowContentMutationUntil) return false;

  let count = 0;

  for (const mutation of mutations) {
    if (!mutationTargetsProtectedComposerContent(mutation)) continue;
    if (!mutation.target.isConnected) continue;

    for (const node of mutation.removedNodes) {
      const text = getNodeText(node);
      if (!textIncludes(lastText, text)) continue;
      if (textIncludes(getComposerText(protectedComposer), text)) continue;

      const nextSibling =
        mutation.nextSibling?.parentNode === mutation.target ? mutation.nextSibling : null;
      mutation.target.insertBefore(node, nextSibling);
      count += 1;
    }
  }

  if (!count) return false;

  rememberComposerPosition();

  if (Date.now() - lastContentPreserveLogAt > 250) {
    log('preserved original composer content nodes', {
      nodes: count,
      chars: getComposerText(protectedComposer).length,
    });
    lastContentPreserveLogAt = Date.now();
  }

  return true;
}

function handleInput(event) {
  const composer = composerFromTarget(event.target);
  if (!composer) return;

  if (event.type === 'beforeinput' && beforeInputMayRemoveContent(event)) {
    allowComposerContentMutation();
  }

  protectComposer(composer, event.type);

  if (!composerHasFocus(composer) && isBlank(getComposerText(composer))) {
    releaseProtection('empty composer input while unfocused');
  }
}

function handleFocusIn(event) {
  const composer = composerFromTarget(event.target);
  if (composer) protectComposer(composer, 'focusin');
}

function handleFocusOut() {
  setTimeout(() => {
    if (!protectedComposer) return;

    protectedHadFocus = composerHasFocus(protectedComposer);
    if (!protectedHadFocus && isBlank(lastText)) releaseProtection('empty composer blur');
  }, 0);
}

function handleKeydown(event) {
  if (event.key === 'Backspace' || event.key === 'Delete') {
    const composer = composerFromTarget(event.target);
    if (composer) allowComposerContentMutation();
    return;
  }

  if (event.key !== 'Enter') return;
  if (event.shiftKey || event.altKey || event.isComposing) return;

  const composer = composerFromTarget(event.target);
  if (!composer || isBlank(getComposerText(composer))) return;

  releaseProtection('enter submit');
}

function handleClick(event) {
  const target = event.target instanceof Element ? event.target : event.target?.parentElement;
  const button = target?.closest(SEND_BUTTON_SELECTOR);
  if (!button) return;

  const composer = findComposer();
  if (!composer || isBlank(getComposerText(composer))) return;

  releaseProtection('send button submit');
}

function handleSubmit(event) {
  const form = event.target instanceof HTMLFormElement ? event.target : null;
  const composer = form?.querySelector(COMPOSER_TARGET_SELECTOR);
  if (!composer || !isComposerCandidate(composer) || isBlank(getComposerText(composer))) return;

  releaseProtection('form submit');
}

function bindRouteChanges() {
  if (history[HISTORY_PATCHED_KEY]) return;

  history[HISTORY_PATCHED_KEY] = true;

  for (const method of ['pushState', 'replaceState']) {
    const original = history[method];

    history[method] = function patchedHistoryMethod(...args) {
      const result = original.apply(this, args);
      log('route changed', { method, url: location.href });
      scheduleScan(`history.${method}`);
      return result;
    };
  }

  addEventListener('popstate', () => {
    log('route changed', { method: 'popstate', url: location.href });
    scheduleScan('popstate');
  });
}

function observeComposer() {
  if (!document.documentElement) {
    setTimeout(observeComposer, 0);
    return;
  }

  const observer = new MutationObserver((mutations) => {
    if (protectedComposer && mutations.some(mutationContainsProtectedComposer)) {
      log('protected composer removed by DOM mutation', { mutations: mutations.length });
      scheduleReattach(`mutation:${mutations.length}`);
      return;
    }

    if (preserveRemovedComposerContent(mutations)) return;

    scheduleScan(`mutation:${mutations.length}`);
  });

  observer.observe(document.documentElement, { childList: true, subtree: true });
  log('mutation observer started');
}

function bindEvents() {
  document.addEventListener('focusin', handleFocusIn, true);
  document.addEventListener('focusout', handleFocusOut, true);
  document.addEventListener('beforeinput', handleInput, true);
  document.addEventListener('input', handleInput, true);
  document.addEventListener('compositionend', handleInput, true);
  document.addEventListener('keydown', handleKeydown, true);
  document.addEventListener('click', handleClick, true);
  document.addEventListener('submit', handleSubmit, true);
}

function start() {
  log('script started', {
    version: SCRIPT_VERSION,
    readyState: document.readyState,
    url: location.href,
  });
  bindEvents();
  bindRouteChanges();
  observeComposer();

  for (const delay of [0, 100, 300, 750, 1500, 3000, 6000]) {
    setTimeout(() => scan(`startup:${delay}`), delay);
  }
}

start();
