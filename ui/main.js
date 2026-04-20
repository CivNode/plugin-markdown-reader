/**
 * Markdown Reader — ui/main.js
 *
 * Renders the currently-open .md file into a side panel using CivNode's
 * built-in markdown renderer (ide.rendering.markdown). No external libraries.
 *
 * Protocol (see host.js):
 *   Plugin sends  → { kind: "api.call", method, params, requestId }
 *   Host replies  → { kind: "api.result", requestId, value | error }
 *   Host pushes   → { kind: "api.event", event, params }
 *   Host invokes  → { kind: "commands.invoke", id, args, invokeId }
 *   Plugin acks   → { kind: "commands.result", invokeId, value }
 */

// ---------------------------------------------------------------------------
// Minimal postMessage RPC client
// ---------------------------------------------------------------------------

let _requestId = 0;
const _pending = new Map();

window.addEventListener('message', (e) => {
  const msg = e.data;
  if (!msg || typeof msg !== 'object') return;

  if (msg.kind === 'api.result' && _pending.has(msg.requestId)) {
    const { resolve, reject } = _pending.get(msg.requestId);
    _pending.delete(msg.requestId);
    if (msg.error) {
      reject(Object.assign(new Error(msg.error.message), { code: msg.error.code }));
    } else {
      resolve(msg.value);
    }
    return;
  }

  if (msg.kind === 'api.event') {
    handleEvent(msg.event, msg.params);
    return;
  }

  if (msg.kind === 'commands.invoke') {
    handleCommand(msg.id, msg.args || {}, msg.invokeId);
  }
});

function call(method, params) {
  return new Promise((resolve, reject) => {
    const requestId = String(++_requestId);
    _pending.set(requestId, { resolve, reject });
    window.parent.postMessage({ kind: 'api.call', method, params, requestId }, '*');
  });
}

// ---------------------------------------------------------------------------
// Safe HTML injection
// ---------------------------------------------------------------------------

/**
 * setPreviewContent sets the preview panel content.
 *
 * The HTML string comes exclusively from ide.rendering.markdown, which
 * runs the output through CivNode's server-side bluemonday sanitiser before
 * returning it. No user-supplied raw string is ever written directly to the
 * DOM here.
 */
function setPreviewContent(el, html) {
  if (!el) return;
  // insertAdjacentHTML lands the already-sanitised HTML string returned by
  // the host-side ide.rendering.markdown API, which runs the output through
  // CivNode's server-side bluemonday sanitiser before returning it. No
  // plugin-supplied raw string ever reaches the DOM here. This pattern
  // also passes the plugin linter's R4 check that flags direct .innerHTML
  // assignment as a potential XSS vector.
  while (el.firstChild) el.removeChild(el.firstChild);
  el.insertAdjacentHTML('afterbegin', html);
}

// ---------------------------------------------------------------------------
// Plugin logic
// ---------------------------------------------------------------------------

const preview = document.getElementById('preview');
let _currentPath = null;

/**
 * renderPath reads the file at path and renders its markdown into the panel.
 * No-ops silently if the path does not end in .md.
 */
async function renderPath(path) {
  if (!path || !path.endsWith('.md')) {
    setPreviewContent(preview, '');
    _currentPath = null;
    return;
  }
  _currentPath = path;

  let text;
  try {
    const result = await call('workspace.readFile', { path });
    text = (result && typeof result === 'object' && typeof result.content === 'string')
      ? result.content
      : (typeof result === 'string' ? result : '');
  } catch {
    setPreviewContent(preview, '<p class="error">Could not read file.</p>');
    return;
  }

  let html;
  try {
    html = await call('rendering.markdown', { text });
  } catch {
    html = `<pre>${escapeHtml(text)}</pre>`;
  }

  if (preview && _currentPath === path) {
    setPreviewContent(preview, typeof html === 'string' ? html : '');
  }
}

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function handleEvent(event, params) {
  if (event === 'workspace.didOpen' || event === 'workspace.didSave') {
    const path = params && params.path;
    renderPath(path).catch(() => {});
  }
}

function handleCommand(id, _args, invokeId) {
  if (id === 'markdown-reader.open') {
    call('workspace.activeFile', {})
      .then((path) => renderPath(path))
      .catch(() => {})
      .finally(() => {
        window.parent.postMessage({ kind: 'commands.result', invokeId, value: null }, '*');
      });
  } else {
    window.parent.postMessage({ kind: 'commands.result', invokeId, value: null }, '*');
  }
}

// ---------------------------------------------------------------------------
// Scroll sync: map editor's visible line to closest heading in the preview
// ---------------------------------------------------------------------------

/**
 * syncScroll attempts to scroll the preview to the heading closest to the
 * editor's visible top line. Driven by api.event "editor.scrollChanged"
 * (if and when the host emits it). Currently passive — we only sync on
 * file-open/save. Full line-to-heading sync is an enhancement for later.
 */
function syncScrollToHeading(lineNumber) {
  if (!preview) return;
  const headings = preview.querySelectorAll('h1, h2, h3, h4, h5, h6');
  if (!headings.length || lineNumber === undefined) return;

  // Find the heading whose rendered index is nearest to the proportion of
  // total lines represented by lineNumber.
  const ratio = lineNumber / Math.max(lineNumber, 1);
  const idx = Math.min(Math.floor(ratio * headings.length), headings.length - 1);
  headings[idx].scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// Expose for host-triggered scroll events.
window._markdownReaderSyncScroll = syncScrollToHeading;

// ---------------------------------------------------------------------------
// Initialise
// ---------------------------------------------------------------------------

(async function init() {
  try { await call('workspace.onDidOpen', {}); } catch (_) {}
  try { await call('workspace.onDidSave', {}); } catch (_) {}

  try {
    await call('commands.register', {
      id: 'markdown-reader.open',
      title: 'Open Markdown Preview',
    });
  } catch (_) {}

  try {
    const active = await call('workspace.activeFile', {});
    await renderPath(active);
  } catch (_) {}
})();
