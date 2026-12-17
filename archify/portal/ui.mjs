import { DIAGRAM_SUBTYPES } from './catalog.mjs';

const CATEGORIES = [
  { id: 'diagrams', label: 'Native Diagrams', accent: 'var(--cyan)' },
  { id: 'explainer', label: 'Explainer', accent: 'var(--violet)' },
  { id: 'analysis', label: 'Code Analysis', accent: 'var(--green)' },
  { id: 'stories', label: 'Stories and Motion', accent: 'var(--amber)' },
  { id: 'pr', label: 'PR Review', accent: 'var(--rose)' },
];

export function renderPortalHtml() {
  const subtypesJson = JSON.stringify([...DIAGRAM_SUBTYPES]);
  const categoriesJson = JSON.stringify(CATEGORIES);

  return `<!doctype html>
<html lang="en" data-theme="dark">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Archify Portal</title>
<style>
  :root {
    --canvas: #020617;
    --surface: #0F172A;
    --surface-2: #162033;
    --ink: #FFFFFF;
    --muted: #94A3B8;
    --dim: #475569;
    --border: #1E293B;
    --cyan: #22D3EE;
    --green: #34D399;
    --violet: #A78BFA;
    --amber: #FBBF24;
    --rose: #FB7185;
    --mono: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    --sans: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  }
  [data-theme="light"] {
    --canvas: #F8FAFC;
    --surface: #FFFFFF;
    --surface-2: #F1F5F9;
    --ink: #0F172A;
    --muted: #475569;
    --dim: #64748B;
    --border: #CBD5E1;
    --cyan: #0284C7;
    --green: #059669;
    --violet: #6D28D9;
    --amber: #B45309;
    --rose: #BE123C;
  }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; background: var(--canvas); color: var(--ink); font-family: var(--sans); font-size: 14px; line-height: 1.5; }
  button, input, a { font: inherit; color: inherit; }
  :focus-visible { outline: 2px solid var(--cyan); outline-offset: 2px; }
  @media (prefers-reduced-motion: reduce) { *, *::before, *::after { transition: none !important; animation: none !important; } }

  .shell { display: grid; grid-template-columns: 248px minmax(0, 1fr); min-height: 100vh; }
  .rail { background: var(--surface); border-right: 1px solid var(--border); display: flex; flex-direction: column; justify-content: space-between; padding: 14px; gap: 14px; }
  .brand-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .brand { font-family: var(--mono); font-size: 11px; font-weight: 700; letter-spacing: 0.12em; color: var(--cyan); }
  .root-name { font-family: var(--mono); font-size: 12px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; margin-top: 4px; }
  .btn { background: var(--surface-2); border: 1px solid var(--border); border-radius: 8px; padding: 6px 10px; font-family: var(--mono); font-size: 12px; cursor: pointer; text-decoration: none; display: inline-flex; align-items: center; gap: 6px; }
  .btn:hover { border-color: var(--cyan); }
  .btn-primary { border-color: var(--cyan); color: var(--cyan); }

  .nav-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
  .nav-btn { width: 100%; background: transparent; border: 1px solid transparent; border-radius: 8px; padding: 7px 10px; text-align: left; display: flex; align-items: center; justify-content: space-between; gap: 8px; cursor: pointer; font-size: 13px; }
  .nav-btn:hover { background: var(--surface-2); }
  .nav-btn[aria-current="true"] { background: var(--surface-2); border-color: var(--cyan); color: var(--ink); font-weight: 600; }
  .count { font-family: var(--mono); font-size: 11px; color: var(--muted); }
  .subtypes { list-style: none; margin: 2px 0 4px 12px; padding: 0 0 0 8px; border-left: 1px solid var(--border); display: flex; flex-direction: column; gap: 2px; }
  .subtypes[hidden] { display: none; }
  .sub-btn { width: 100%; background: transparent; border: 1px solid transparent; border-radius: 6px; padding: 4px 8px; text-align: left; display: flex; align-items: center; justify-content: space-between; cursor: pointer; font-family: var(--mono); font-size: 12px; color: var(--muted); }
  .sub-btn:hover, .sub-btn[aria-current="true"] { background: var(--surface-2); color: var(--ink); }
  .rail-footer { border-top: 1px solid var(--border); padding-top: 12px; display: flex; flex-direction: column; gap: 8px; }

  .main { padding: 18px 22px; display: flex; flex-direction: column; gap: 14px; min-width: 0; }
  .toolbar { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
  .search { flex: 1; min-width: 220px; background: var(--surface); border: 1px solid var(--border); border-radius: 8px; padding: 9px 12px; font-family: var(--mono); font-size: 13px; }
  .banner { background: var(--surface); border: 1px solid var(--rose); color: var(--rose); border-radius: 8px; padding: 10px 12px; font-family: var(--mono); font-size: 12px; }
  .empty { background: var(--surface); border: 1px dashed var(--border); border-radius: 10px; padding: 28px; text-align: center; color: var(--muted); font-family: var(--mono); font-size: 12px; }

  .rows { display: flex; flex-direction: column; gap: 8px; }
  details.artifact { background: var(--surface); border: 1px solid var(--border); border-radius: 10px; overflow: hidden; }
  details.artifact[open] { border-color: var(--cyan); }
  summary.artifact-summary { list-style: none; display: grid; grid-template-columns: minmax(0, 1fr) auto auto; align-items: center; gap: 12px; padding: 11px 14px; cursor: pointer; }
  summary.artifact-summary::-webkit-details-marker { display: none; }
  .row-title { font-weight: 600; font-size: 14px; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .row-slug { font-family: var(--mono); font-size: 11px; color: var(--muted); margin-top: 2px; word-break: break-all; }
  .pill { font-family: var(--mono); font-size: 10px; font-weight: 700; letter-spacing: 0.06em; padding: 2px 7px; border-radius: 999px; border: 1px solid var(--border); background: var(--surface-2); text-transform: uppercase; }
  .status { font-family: var(--mono); font-size: 12px; white-space: nowrap; }
  .status-verified { color: var(--green); }
  .status-partial { color: var(--amber); }
  .status-unverified { color: var(--muted); }

  .tray { border-top: 1px solid var(--border); padding: 14px; background: var(--surface-2); display: flex; flex-direction: column; gap: 12px; }
  .tray-actions { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
  .tray-note { font-family: var(--mono); font-size: 11px; color: var(--muted); }
  .tray-section h3 { margin: 0 0 6px; font-family: var(--mono); font-size: 11px; text-transform: uppercase; letter-spacing: 0.1em; color: var(--muted); }
  .ep-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
  .ep-item { display: flex; align-items: center; justify-content: space-between; gap: 10px; background: var(--surface); border: 1px solid var(--border); border-radius: 8px; padding: 7px 10px; font-family: var(--mono); font-size: 12px; flex-wrap: wrap; }
  .ep-meta { color: var(--muted); font-size: 11px; }

  @media (max-width: 768px) {
    .shell { grid-template-columns: 1fr; }
    .rail { border-right: none; border-bottom: 1px solid var(--border); }
  }
</style>
</head>
<body>
<div class="shell">
  <aside class="rail" aria-label="Artifact Navigation">
    <div>
      <div class="brand-row">
        <span class="brand">ARCHIFY PORTAL</span>
        <button type="button" id="theme-toggle" class="btn" aria-label="Toggle Dark or Light theme">Dark</button>
      </div>
      <div id="root-name" class="root-name">Loading workspace...</div>
      <nav aria-label="Artifact Categories" style="margin-top: 14px;">
        <ul id="nav-list" class="nav-list"></ul>
      </nav>
    </div>
    <div class="rail-footer">
      <button type="button" id="diag-btn" class="nav-btn">
        <span>Diagnostics</span>
        <span id="diag-count" class="count">0</span>
      </button>
      <button type="button" id="refresh-btn" class="btn">Refresh Catalog</button>
    </div>
  </aside>
  <main class="main" aria-label="Artifact List">
    <div class="toolbar">
      <input id="search-input" class="search" type="search" placeholder="Search title, slug, type, files, receipts (/ or ⌘K)" aria-label="Search artifacts">
      <span id="summary-count" class="count"></span>
    </div>
    <div id="error-banner" class="banner" hidden role="alert"></div>
    <div id="content" class="rows"></div>
  </main>
</div>
<script>
(() => {
  const DIAGRAM_SUBTYPES = ${subtypesJson};
  const CATEGORIES = ${categoriesJson};
  const THEME_KEY = 'archify-portal-theme';

  const state = {
    catalog: null,
    diagnostics: null,
    view: 'all',
    subtype: null,
    subtypesOpen: true,
    query: '',
  };

  function loadTheme() {
    try {
      const saved = window.localStorage.getItem(THEME_KEY);
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {}
    return 'dark';
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    const btn = document.getElementById('theme-toggle');
    btn.textContent = theme === 'dark' ? 'Dark' : 'Light';
    try { window.localStorage.setItem(THEME_KEY, theme); } catch {}
  }

  function showError(msg) {
    const el = document.getElementById('error-banner');
    if (!msg) { el.hidden = true; el.textContent = ''; return; }
    el.hidden = false;
    el.textContent = msg;
  }

  function formatBytes(n) {
    if (typeof n !== 'number' || Number.isNaN(n)) return '';
    if (n < 1024) return n + ' B';
    if (n < 1048576) return (n / 1024).toFixed(1) + ' KiB';
    return (n / 1048576).toFixed(1) + ' MiB';
  }

  function statusLabel(v) {
    if (v === 'verified') return { text: '✓ Verified', cls: 'status status-verified' };
    if (v === 'partial') return { text: '◐ Partial', cls: 'status status-partial' };
    return { text: '○ Unverified', cls: 'status status-unverified' };
  }

  function copyEndpointUrl(relUrl, button) {
    const full = new URL('/' + relUrl.replace(/^\\/+/, ''), window.location.origin).href;
    const done = () => {
      const prev = button.textContent;
      button.textContent = 'Copied';
      setTimeout(() => { button.textContent = prev; }, 1200);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(full).then(done, () => fallbackCopy(full, done));
    } else {
      fallbackCopy(full, done);
    }
  }

  function fallbackCopy(text, cb) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch {}
    document.body.removeChild(ta);
    cb();
  }

  function renderNav() {
    const list = document.getElementById('nav-list');
    list.textContent = '';
    const counts = state.catalog ? state.catalog.counts : { total: 0, diagrams: 0, explainer: 0, analysis: 0, stories: 0, pr: 0 };

    const allLi = document.createElement('li');
    const allBtn = document.createElement('button');
    allBtn.type = 'button';
    allBtn.className = 'nav-btn';
    allBtn.setAttribute('aria-current', state.view === 'all' ? 'true' : 'false');
    const allLabel = document.createElement('span');
    allLabel.textContent = 'All Artifacts';
    const allCount = document.createElement('span');
    allCount.className = 'count';
    allCount.textContent = String(counts.total || 0);
    allBtn.append(allLabel, allCount);
    allBtn.addEventListener('click', () => { state.view = 'all'; state.subtype = null; render(); });
    allLi.appendChild(allBtn);
    list.appendChild(allLi);

    const subtypeCounts = Object.create(null);
    for (const item of (state.catalog ? state.catalog.items : [])) {
      if (item.category === 'diagrams') {
        subtypeCounts[item.type] = (subtypeCounts[item.type] || 0) + 1;
      }
    }

    for (const cat of CATEGORIES) {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'nav-btn';
      btn.setAttribute('aria-current', state.view === cat.id && !state.subtype ? 'true' : 'false');
      const lbl = document.createElement('span');
      lbl.textContent = cat.label;
      const cnt = document.createElement('span');
      cnt.className = 'count';
      cnt.textContent = String(counts[cat.id] || 0);
      btn.append(lbl, cnt);
      btn.addEventListener('click', () => {
        if (cat.id === 'diagrams' && state.view === 'diagrams' && !state.subtype) {
          state.subtypesOpen = !state.subtypesOpen;
        } else {
          state.view = cat.id;
          state.subtype = null;
          if (cat.id === 'diagrams') state.subtypesOpen = true;
        }
        render();
      });
      li.appendChild(btn);

      if (cat.id === 'diagrams') {
        const subUl = document.createElement('ul');
        subUl.className = 'subtypes';
        subUl.hidden = !state.subtypesOpen;
        for (const sub of DIAGRAM_SUBTYPES) {
          const sLi = document.createElement('li');
          const sBtn = document.createElement('button');
          sBtn.type = 'button';
          sBtn.className = 'sub-btn';
          sBtn.setAttribute('aria-current', state.view === 'diagrams' && state.subtype === sub ? 'true' : 'false');
          const sLbl = document.createElement('span');
          sLbl.textContent = sub;
          const sCnt = document.createElement('span');
          sCnt.className = 'count';
          sCnt.textContent = String(subtypeCounts[sub] || 0);
          sBtn.append(sLbl, sCnt);
          sBtn.addEventListener('click', () => { state.view = 'diagrams'; state.subtype = sub; render(); });
          sLi.appendChild(sBtn);
          subUl.appendChild(sLi);
        }
        li.appendChild(subUl);
      }
      list.appendChild(li);
    }

    const diagBtn = document.getElementById('diag-btn');
    diagBtn.setAttribute('aria-current', state.view === 'diagnostics' ? 'true' : 'false');
    document.getElementById('diag-count').textContent = String(state.diagnostics ? state.diagnostics.skipped.length : 0);
  }

  function matchesQuery(item, q) {
    if (!q) return true;
    const hay = [
      item.title,
      item.slug,
      item.category,
      item.type,
      ...(item.files || []).map((f) => f.name),
      ...(item.receipts || []).map((r) => r.name),
    ].join(' ').toLowerCase();
    return hay.includes(q);
  }

  function categoryNote(item) {
    if (item.category === 'explainer') return 'Client-side PDF and long-image export runs inside reader.js.';
    if (item.category === 'analysis') return 'Interactive re-analysis runs in standalone archify start.';
    if (item.category === 'stories' && item.storyMarker) return 'Discovered via marker ' + item.storyMarker + '.';
    return '';
  }

  function renderDiagnostics(container) {
    const d = state.diagnostics;
    if (!d || d.skipped.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty';
      empty.textContent = 'No skipped files or scan diagnostics recorded.';
      container.appendChild(empty);
      return;
    }
    for (const entry of d.skipped) {
      const card = document.createElement('div');
      card.className = 'ep-item';
      const left = document.createElement('div');
      const code = document.createElement('span');
      code.className = 'pill';
      code.textContent = entry.code;
      const p = document.createElement('span');
      p.style.marginLeft = '8px';
      p.textContent = entry.path;
      left.append(code, p);
      const reason = document.createElement('span');
      reason.className = 'ep-meta';
      reason.textContent = entry.reason;
      card.append(left, reason);
      container.appendChild(card);
    }
  }

  function renderItems(container) {
    const q = state.query.trim().toLowerCase();
    const items = (state.catalog ? state.catalog.items : []).filter((item) => {
      if (state.view !== 'all' && item.category !== state.view) return false;
      if (state.subtype && item.type !== state.subtype) return false;
      return matchesQuery(item, q);
    });

    document.getElementById('summary-count').textContent = items.length + ' item(s)';
    if (items.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty';
      empty.textContent = 'No matching Archify artifacts found in this workspace.';
      container.appendChild(empty);
      return;
    }

    for (const item of items) {
      const details = document.createElement('details');
      details.className = 'artifact';

      const summary = document.createElement('summary');
      summary.className = 'artifact-summary';

      const mainCol = document.createElement('div');
      const titleRow = document.createElement('div');
      titleRow.className = 'row-title';
      const catPill = document.createElement('span');
      catPill.className = 'pill';
      catPill.textContent = item.type;
      const titleSpan = document.createElement('span');
      titleSpan.textContent = item.title;
      titleRow.append(catPill, titleSpan);

      const slugRow = document.createElement('div');
      slugRow.className = 'row-slug';
      slugRow.textContent = item.slug + ' · ' + item.files.length + ' file(s) · ' + item.receipts.length + ' receipt(s)';
      mainCol.append(titleRow, slugRow);

      const st = statusLabel(item.verification);
      const stEl = document.createElement('span');
      stEl.className = st.cls;
      stEl.textContent = st.text;

      const openLink = document.createElement('a');
      openLink.className = 'btn';
      openLink.href = '/' + item.primaryUrl;
      openLink.target = '_blank';
      openLink.rel = 'noopener noreferrer';
      openLink.textContent = 'Open ↗';
      openLink.addEventListener('click', (e) => e.stopPropagation());

      summary.append(mainCol, stEl, openLink);
      details.appendChild(summary);

      const tray = document.createElement('div');
      tray.className = 'tray';

      const actions = document.createElement('div');
      actions.className = 'tray-actions';
      const fullLink = document.createElement('a');
      fullLink.className = 'btn btn-primary';
      fullLink.href = '/' + item.primaryUrl;
      fullLink.target = '_blank';
      fullLink.rel = 'noopener noreferrer';
      fullLink.textContent = 'Open Full-Viewport ↗';

      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'btn';
      copyBtn.textContent = 'Copy Endpoint URL';
      copyBtn.addEventListener('click', () => copyEndpointUrl(item.primaryUrl, copyBtn));
      actions.append(fullLink, copyBtn);
      tray.appendChild(actions);

      const note = categoryNote(item);
      if (note) {
        const noteEl = document.createElement('div');
        noteEl.className = 'tray-note';
        noteEl.textContent = note;
        tray.appendChild(noteEl);
      }

      const filesSec = document.createElement('div');
      filesSec.className = 'tray-section';
      const fHead = document.createElement('h3');
      fHead.textContent = 'Delivered Files and Endpoints';
      const fUl = document.createElement('ul');
      fUl.className = 'ep-list';
      for (const f of item.files) {
        const li = document.createElement('li');
        li.className = 'ep-item';
        const left = document.createElement('span');
        left.textContent = f.name + ' (' + f.role + ', ' + formatBytes(f.bytes) + ')';
        const link = document.createElement('a');
        link.className = 'btn';
        link.href = '/' + f.url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = f.role === 'video' ? 'Stream 206 ↗' : 'Open ↗';
        li.append(left, link);
        fUl.appendChild(li);
      }
      filesSec.append(fHead, fUl);
      tray.appendChild(filesSec);

      if (item.receipts.length > 0) {
        const recSec = document.createElement('div');
        recSec.className = 'tray-section';
        const rHead = document.createElement('h3');
        rHead.textContent = 'Verification Receipts';
        const rUl = document.createElement('ul');
        rUl.className = 'ep-list';
        for (const r of item.receipts) {
          const li = document.createElement('li');
          li.className = 'ep-item';
          const left = document.createElement('span');
          left.textContent = r.name + ' (' + r.kind + ')';
          const link = document.createElement('a');
          link.className = 'btn';
          link.href = '/' + r.url;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          link.textContent = 'Inspect ↗';
          li.append(left, link);
          rUl.appendChild(li);
        }
        recSec.append(rHead, rUl);
        tray.appendChild(recSec);
      }

      details.appendChild(tray);
      container.appendChild(details);
    }
  }

  function render() {
    document.getElementById('root-name').textContent = state.catalog ? state.catalog.rootName : 'Workspace';
    renderNav();
    const container = document.getElementById('content');
    container.textContent = '';
    if (state.view === 'diagnostics') {
      document.getElementById('summary-count').textContent = (state.diagnostics ? state.diagnostics.skipped.length : 0) + ' diagnostic(s)';
      renderDiagnostics(container);
    } else {
      renderItems(container);
    }
  }

  async function loadInitial() {
    showError('');
    try {
      const [catRes, diagRes] = await Promise.all([
        fetch('/api/catalog.json', { cache: 'no-store' }),
        fetch('/api/diagnostics.json', { cache: 'no-store' }),
      ]);
      if (!catRes.ok) throw new Error('Failed to load catalog (' + catRes.status + ')');
      if (!diagRes.ok) throw new Error('Failed to load diagnostics (' + diagRes.status + ')');
      state.catalog = await catRes.json();
      state.diagnostics = await diagRes.json();
      render();
    } catch (err) {
      showError(err.message || 'Failed to load portal data.');
    }
  }

  async function refreshCatalog() {
    showError('');
    const btn = document.getElementById('refresh-btn');
    btn.disabled = true;
    btn.textContent = 'Refreshing...';
    try {
      const catRes = await fetch('/api/catalog.json?refresh=1', { cache: 'no-store' });
      if (!catRes.ok) {
        const body = await catRes.json().catch(() => ({}));
        throw new Error(body.error || 'Refresh failed (' + catRes.status + ')');
      }
      state.catalog = await catRes.json();
      const diagRes = await fetch('/api/diagnostics.json', { cache: 'no-store' });
      if (diagRes.ok) state.diagnostics = await diagRes.json();
      render();
    } catch (err) {
      showError(err.message || 'Refresh failed.');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Refresh Catalog';
    }
  }

  applyTheme(loadTheme());
  document.getElementById('theme-toggle').addEventListener('click', () => {
    const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    applyTheme(next);
  });
  document.getElementById('diag-btn').addEventListener('click', () => { state.view = 'diagnostics'; state.subtype = null; render(); });
  document.getElementById('refresh-btn').addEventListener('click', refreshCatalog);
  const searchEl = document.getElementById('search-input');
  searchEl.addEventListener('input', () => { state.query = searchEl.value; render(); });
  window.addEventListener('keydown', (e) => {
    if ((e.key === '/' && document.activeElement !== searchEl && !['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName))
      || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k')) {
      e.preventDefault();
      searchEl.focus();
      searchEl.select();
    }
  });
  loadInitial();
})();
</script>
</body>
</html>
`;
}
