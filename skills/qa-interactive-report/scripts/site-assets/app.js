(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const X_SVG = '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" fill="none"/></svg>';
  const MORE_SVG = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><circle cx="3" cy="8" r="1.3" fill="currentColor"/><circle cx="8" cy="8" r="1.3" fill="currentColor"/><circle cx="13" cy="8" r="1.3" fill="currentColor"/></svg>';
  const HIDE_KEY = 'qa:hide-done';
  const svgIcon = d => `<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const EYE_SVG = svgIcon('<path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8Z"/><circle cx="8" cy="8" r="2"/>');
  const EYE_OFF_SVG = svgIcon('<path d="M2 2l12 12M6.6 3.7A6.6 6.6 0 0 1 8 3.5c4 0 6.5 4.5 6.5 4.5a11 11 0 0 1-2 2.5M4.2 5.2A11 11 0 0 0 1.5 8S4 12.5 8 12.5c1 0 1.9-.3 2.7-.7M6.8 6.8a2 2 0 0 0 2.4 2.4"/>');
  const COLLAPSE_KEY = 'qa:collapsed';
  const loadCollapsed = () => { try { return new Set(JSON.parse(localStorage.getItem(COLLAPSE_KEY) || '[]')); } catch (e) { return new Set(); } };
  const CHEVRON_SVG = svgIcon('<path d="M4 6l4 4 4-4"/>');
  const DOWNLOAD_SVG = svgIcon('<path d="M8 2v8M4.5 6.5 8 10l3.5-3.5M2.5 13h11"/>');
  const UPLOAD_SVG = svgIcon('<path d="M8 10V2M4.5 5.5 8 2l3.5 3.5M2.5 13h11"/>');

  let S = null;
  let readOnly = false;
  let hideDone = false;
  const animIds = new Set();
  let openMenu = null;
  let seeded = false;
  let seeding = false;
  const doneAtLoad = new Set();

  const itemState = id => {
    const items = (S && S.items) || {};
    if (items[id]) return items[id];
    const m = /^(.+)-c\d+$/.exec(id);
    return (m && items[m[1] + '-c']) || {};
  };
  const isCancelled = id => !!itemState(id).cancelled;
  const isChecked = id => !!itemState(id).checked;


  function init() {
    readOnly = !!QAState.readOnly;
    document.body.classList.toggle('qa-readonly', readOnly);
    $$('.qi').forEach(decorateItem);
    $$('article[data-fid]').forEach(decorateCard);
    initStatus();
    $$('article[data-fid] .qtext, article[data-fid] .fold :is(p, li), article[data-fid] h3').forEach(el => {
      const spec = el.matches('.qtext') && el.dataset.spec;
      if (spec) el.textContent = spec;
      addCode(el);
      if (el.matches('.qtext') && !spec) {
        breakBeforeQuotes(el);
        breakSteps(el);
      }
      replaceText(el, /(\*\*.+?\*\*)/, bold);
      addBadges(el);
    });
    buildTopBar();
    initPriority();
    if (QAState.embed) buildEmbedBanner();
    document.addEventListener('click', onDocClick);
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closeMenu(true); });
    window.addEventListener('resize', () => closeMenu());
    window.addEventListener('scroll', () => closeMenu(), true);
    S = QAState.get();
    render(null);
    QAState.on((st, change) => { S = st; render(change); });
  }

  function decorateItem(li) {
    const id = li.dataset.item;
    li.dataset.text = (li.querySelector('.qtext') || li).textContent.trim();
    if (!li.querySelector('.qtext')) {
      const span = document.createElement('span');
      span.className = 'qtext';
      while (li.firstChild) span.appendChild(li.firstChild);
      li.appendChild(span);
    }
    const x = document.createElement('button');
    x.type = 'button';
    x.className = 'qx';
    x.title = 'Cancel item';
    x.setAttribute('aria-label', 'Cancel item');
    x.innerHTML = X_SVG;
    x.addEventListener('click', e => {
      e.stopPropagation();
      if (readOnly) return;
      setCancelledWithPair(id, true);
    });
    li.appendChild(x);
    const cb = li.querySelector('input[data-check]');
    if (cb) cb.addEventListener('change', () => {
      if (readOnly) { cb.checked = isChecked(id); return; }
      QAState.setItem(id, { checked: cb.checked });
    });
  }

  function pairedCurIds(id, cancelling) {
    const m = /^(.+)-d(\d+)$/.exec(id);
    const card = m && document.getElementById(m[1]);
    if (!card) return [];
    const des = $$('.qi[data-kind="des"]', card);
    const cur = $$('.qi[data-kind="cur"]', card);
    if (des.length === cur.length) return [cur[Number(m[2])].dataset.item];
    if (cur.length === 1 && (!cancelling || des.every(l => l.dataset.item === id || isCancelled(l.dataset.item)))) return [cur[0].dataset.item];
    return [];
  }

  function setCancelledWithPair(id, cancelled) {
    const at = new Date().toISOString();
    [id, ...pairedCurIds(id, cancelled)].forEach(x => {
      if (cancelled) animIds.add(x);
      QAState.setItem(x, cancelled ? { cancelled: true, at } : { cancelled: false });
    });
  }

  function decorateCard(card) {
    const hr = $('.hr', card);
    if (!hr) return;
    const header = hr.parentElement;
    const body = $('.card', card);
    const folds = $$('.card > .fold', card);
    if (folds.length) {
      const wrap = document.createElement('div');
      wrap.className = 'qfolds';
      folds[0].before(wrap);
      wrap.append(...folds);
    }
    const fold = btn('', 'qfold');
    fold.innerHTML = CHEVRON_SVG;
    const setFold = collapsed => {
      body.classList.toggle('qa-collapsed', collapsed);
      fold.setAttribute('aria-expanded', String(!collapsed));
      fold.title = collapsed ? 'Expand' : 'Collapse';
      fold.setAttribute('aria-label', fold.title + ' ' + card.id);
      const set = loadCollapsed();
      collapsed ? set.add(card.id) : set.delete(card.id);
      try { localStorage.setItem(COLLAPSE_KEY, JSON.stringify([...set])); } catch (e) {}
    };
    fold.addEventListener('click', () => setFold(!body.classList.contains('qa-collapsed')));
    header.prepend(fold);
    header.classList.add('qhead');
    // Toggle on every click, including fast repeats. Ignore only real drags (text selection).
    let down = null;
    header.addEventListener('mousedown', e => {
      down = { x: e.clientX, y: e.clientY };
      if (e.detail > 1) e.preventDefault();
    });
    header.addEventListener('click', e => {
      if (e.target.closest('button, a, input, select, label')) return;
      const moved = down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 4;
      if (moved) return;
      setFold(!body.classList.contains('qa-collapsed'));
    });
    setFold(loadCollapsed().has(card.id));
    const chip = document.createElement('span');
    chip.className = 'qprog';
    chip.hidden = true;
    const badge = $('.badge', hr);
    if (badge && badge.nextSibling) hr.insertBefore(chip, badge.nextSibling); else hr.appendChild(chip);
    const more = $('.qmore', hr);
    if (more) {
      more.innerHTML = MORE_SVG;
      more.setAttribute('aria-haspopup', 'menu');
      more.addEventListener('click', e => { e.stopPropagation(); toggleMenu(card, more); });
    }
    $$('.qlist', card).forEach(list => {
      const box = list.parentElement;
      const rb = btn('', 'qrestore');
      rb.hidden = true;
      rb.setAttribute('aria-haspopup', 'menu');
      rb.addEventListener('click', e => { e.stopPropagation(); toggleMenu(box, rb); });
      list.after(rb);
    });
  }

  /* ---------------- render ---------------- */

  function render() {
    seeding = !seeded;
    seeded = true;
    $$('.qi').forEach(li => {
      const id = li.dataset.item;
      const cancelled = isCancelled(id);
      const cb = li.querySelector('input[data-check]');
      if (cb) { cb.checked = isChecked(id); cb.disabled = readOnly; }
      const done = li.dataset.kind === 'cur' ? curDone(id) : isChecked(id);
      li.classList.toggle('qi-done', !cancelled && done);
      setCancelled(li, cancelled);
    });
    $$('.cur').forEach(cur => {
      const lis = $$('.qi', cur);
      if (lis.length) cur.classList.toggle('qa-hidden', lis.every(l => isCancelled(l.dataset.item)));
    });
    $$('article[data-fid]').forEach(updateCard);
    updatePriorities();
    updateStatuses();
    updateLayers();
    window.QALayers?.refresh();
    if (openMenu) { openMenu.card ? refreshMenu() : 0; }
  }

  function curDone(id) {
    const m = /^(.+)-c(\d*)$/.exec(id);
    if (!m) return false;
    const card = document.getElementById(m[1]);
    if (!card) return false;
    const des = $$('.qi[data-kind="des"]', card);
    const cur = $$('.qi[data-kind="cur"]', card);
    if (m[2] !== '' && des.length === cur.length) {
      const d = des[Number(m[2])];
      return !!d && isChecked(d.dataset.item);
    }
    const live = des.filter(l => !isCancelled(l.dataset.item));
    return live.length > 0 && live.every(l => isChecked(l.dataset.item));
  }

  const isResolved = id => isCancelled(id) || (id.includes('-c') ? curDone(id) : isChecked(id));
  window.QAResolved = isResolved;

  function setCancelled(li, cancelled) {
    const has = li.classList.contains('qi-cancelled');
    if (cancelled === has) return;
    const id = li.dataset.item;
    if (cancelled && animIds.has(id)) {
      animIds.delete(id);
      const h = li.offsetHeight;
      li.style.height = h + 'px';
      li.style.overflow = 'hidden';
      li.getBoundingClientRect();
      li.classList.add('qi-collapsing');
      li.style.height = '0px';
      setTimeout(() => {
        li.classList.remove('qi-collapsing');
        li.style.height = li.style.overflow = '';
        if (isCancelled(id)) li.classList.add('qi-cancelled');
      }, 160);
    } else {
      li.classList.remove('qi-collapsing');
      li.style.height = li.style.overflow = '';
      li.classList.toggle('qi-cancelled', cancelled);
    }
  }

  function updateCard(card) {
    const des = $$('.qi[data-kind="des"]', card);
    const live = des.filter(l => !isCancelled(l.dataset.item));
    const done = live.filter(l => isChecked(l.dataset.item)).length;
    const chip = $('.qprog', card);
    if (chip) {
      chip.hidden = live.length === 0;
      chip.textContent = `${done}/${live.length} done`;
      chip.classList.toggle('all', live.length > 0 && done === live.length);
    }
    $$('.qrestore', card).forEach(rb => {
      const n = cancelledItems(rb.parentElement).length;
      rb.hidden = n === 0;
      rb.textContent = `Restore cancelled (${n})`;
    });
    const cancelledCount = $$('.qi', card).filter(l => isCancelled(l.dataset.item)).length;
    const more = $('.qmore', card);
    if (more) more.hidden = cancelledCount === 0;
    const allDone = live.length > 0 && done === live.length;
    if (seeding && allDone) doneAtLoad.add(card.id);
    card.classList.toggle('qa-done', allDone);
    card.classList.toggle('qa-hide-done', hideDone && allDone && doneAtLoad.has(card.id));
  }

  function layerLinks(id, el) {
    const l = S && S.layers && S.layers[id];
    if (l && Array.isArray(l.links)) return l.links;
    return (el.dataset.links || '').split(/\s+/).filter(Boolean);
  }

  function updateLayers() {
    $$('[data-layer], [data-layer-tip]').forEach(el => {
      const id = el.dataset.layer || el.dataset.layerTip;
      const links = layerLinks(id, el);
      el.classList.toggle('qa-hidden', links.length > 0 && links.every(isResolved));
    });
  }

  /* ---------------- restore menu ---------------- */

  function cancelledItems(card) {
    return $$('.qi', card).filter(l => isCancelled(l.dataset.item));
  }

  function toggleMenu(card, btn) {
    if (openMenu && openMenu.btn === btn) return closeMenu(true);
    closeMenu();
    const el = document.createElement('div');
    el.className = 'qmenu';
    el.setAttribute('role', 'menu');
    document.body.appendChild(el);
    openMenu = { el, card, btn };
    btn.setAttribute('aria-expanded', 'true');
    refreshMenu();
    const r = btn.getBoundingClientRect();
    const w = el.offsetWidth;
    el.style.top = r.bottom + 4 + 'px';
    el.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.right - w)) + 'px';
    const first = $('button', el);
    if (first) first.focus();
  }

  function refreshMenu() {
    const { el, card } = openMenu;
    const items = cancelledItems(card);
    if (!items.length) return closeMenu();
    el.textContent = '';
    items.forEach(li => {
      const row = document.createElement('div');
      row.className = 'qmrow';
      const t = document.createElement('span');
      t.className = 'qmtext';
      t.textContent = li.dataset.text;
      t.title = li.dataset.text;
      row.appendChild(t);
      if (!readOnly) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'qmopt';
        b.textContent = 'Restore';
        b.setAttribute('role', 'menuitem');
        b.addEventListener('click', () => setCancelledWithPair(li.dataset.item, false));
        row.appendChild(b);
      }
      el.appendChild(row);
    });
    if (!readOnly) {
      const all = document.createElement('button');
      all.type = 'button';
      all.className = 'qmopt qmall';
      all.textContent = 'Restore all';
      all.setAttribute('role', 'menuitem');
      all.addEventListener('click', () => items.forEach(li => setCancelledWithPair(li.dataset.item, false)));
      el.appendChild(all);
    }
  }

  function closeMenu(refocus) {
    if (!openMenu) return;
    const { el, btn } = openMenu;
    el.remove();
    btn.setAttribute('aria-expanded', 'false');
    openMenu = null;
    if (refocus) btn.focus();
  }

  function onDocClick(e) {
    if (openMenu && !openMenu.el.contains(e.target) && !openMenu.btn.contains(e.target)) closeMenu();
  }

  /* ---------------- priority ---------------- */

  const PRIS = ['P1', 'P2', 'P3', 'P4'];
  const priFilter = new Set();

  const priorityOf = art => {
    const v = ((S && S.items) || {})[art.dataset.fid];
    return (v && PRIS.includes(v.priority)) ? v.priority : art.dataset.p0;
  };

  function updatePriorities() {
    let changed = false;
    $$('article[data-fid]').forEach(art => {
      const p = priorityOf(art);
      if (art.dataset.p !== p) { art.dataset.p = p; changed = true; }
      const chip = $('.qpri', art);
      if (chip) {
        chip.textContent = p;
        chip.className = 'qpri ' + p.toLowerCase();
        chip.setAttribute('aria-label', `Priority ${p}` + (readOnly ? '' : ', change'));
        chip.disabled = readOnly;
      }
    });
    if (changed && priFilter.size && window.qaApply) window.qaApply();
  }

  function initPriority() {
    window.qaPriOk = r => !priFilter.size || priFilter.has(r.dataset.p);
    window.qaPriHash = () => priFilter.size ? 'priority=' + [...priFilter].join(',') : '';
    const m = /(?:^#|&)priority=([^&]*)/.exec(location.hash);
    if (m) m[1].split(',').filter(p => PRIS.includes(p)).forEach(p => priFilter.add(p));

    const ms = $('#prisel');
    if (ms) {
      const opts = $$('.pfilt', ms);
      const sync = () => opts.forEach(b => b.setAttribute('aria-pressed', String(priFilter.has(b.dataset.v))));
      opts.forEach(b => b.addEventListener('click', () => {
        const v = b.dataset.v;
        priFilter.has(v) ? priFilter.delete(v) : priFilter.add(v);
        sync();
        window.qaApply && window.qaApply();
      }));
      sync();
    }

    $$('.qpri:not(.pfilt)').forEach(chip => chip.addEventListener('click', e => {
      e.stopPropagation();
      if (readOnly) return;
      if (openMenu && openMenu.btn === chip) return closeMenu(true);
      closeMenu();
      const art = chip.closest('article[data-fid]');
      const cur = priorityOf(art);
      const el = document.createElement('div');
      el.className = 'qmenu qprimenu';
      el.setAttribute('role', 'menu');
      PRIS.forEach(p => {
        const b = btn(p, 'qmopt qpriopt');
        b.setAttribute('role', 'menuitemradio');
        b.setAttribute('aria-checked', String(p === cur));
        b.innerHTML = `<span class="qpri ${p.toLowerCase()}">${p}</span>${p === art.dataset.p0 ? '<span class="qpridef">default</span>' : ''}`;
        b.addEventListener('click', () => {
          QAState.setItem(art.dataset.fid, { priority: p });
          closeMenu(true);
        });
        el.appendChild(b);
      });
      document.body.appendChild(el);
      openMenu = { el, card: null, btn: chip };
      chip.setAttribute('aria-expanded', 'true');
      const r = chip.getBoundingClientRect();
      el.style.top = r.bottom + 4 + 'px';
      el.style.left = Math.max(8, Math.min(window.innerWidth - el.offsetWidth - 8, r.left)) + 'px';
      const sel = $('[aria-checked="true"]', el) || $('button', el);
      if (sel) sel.focus();
    }));
    updatePriorities();
    if (priFilter.size && window.qaApply) window.qaApply();
  }

  const VALUE = /(#[0-9a-f]{6}(?![0-9a-f])|(?<=\bicon:? )[a-z]+(?:-[a-z]+)+|\bweight \d{3}\b|(?<=\bweight: )\d{3}\b|\b\d+\/\d+(?= weight)|\b\d+(?:\.\d+)?(?: ?px)?\/\d+(?:\.\d+)? ?px\b|\b\d+(?: \/ \d+)+ ?px\b|\b\d+(?:\.\d+)? ?px\b)/i;

  const QUOTED = /(?<!\w|== )('(?=\S).*?(?<=\S)'|"(?=\S)[^"]*?(?<=\S)")(?!\w)/;

  function addCode(root) {
    replaceText(root, QUOTED, quote => {
      const code = document.createElement('code');
      code.className = 'qquote';
      const body = quote.slice(1, -1).split(/(\*\*.+?\*\*)/).map((part, i) => (i % 2 ? bold(part) : part));
      code.append(hidden(quote[0]), ...body, hidden(quote[0]));
      return code;
    });
  }

  function breakBeforeQuotes(root) {
    root.querySelectorAll('code.qquote').forEach(code => {
      const before = document.createRange();
      before.setStart(root, 0);
      before.setEndBefore(code);
      if (before.toString().trim()) code.before(document.createElement('br'));
    });
    replaceNextLabel(root);
  }

  function replaceNextLabel(root) {
    root.querySelectorAll('code.qquote').forEach(code => {
      const node = code.nextSibling;
      const m = node && node.nodeType === Node.TEXT_NODE && node.nodeValue.match(/^([.,;] )(body|Steps)\b/);
      if (!m) return;
      const [, mark, word] = m;
      const label = document.createElement('span');
      label.className = 'qlabel';
      label.textContent = word;
      node.nodeValue = node.nodeValue.slice(m[0].length);
      node.before(word === 'body' ? hidden(mark) : mark, document.createElement('br'), label);
    });
  }

  function bold(marked) {
    const b = document.createElement('b');
    b.append(hidden('**'), marked.slice(2, -2), hidden('**'));
    return b;
  }

  function breakSteps(root) {
    if (!/^\s*1\. .+ 2\. /.test(root.textContent)) return;
    breakAt(root, / (?=[2-9]\. )/);
  }

  function breakAt(root, separator) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(node => {
      if (node.parentElement.closest('code')) return;
      const parts = node.nodeValue.split(separator);
      if (parts.length < 2) return;
      node.replaceWith(...parts.flatMap((part, i) => (i ? [document.createElement('br'), part] : [part])));
    });
  }

  function hidden(mark) {
    const el = document.createElement('span');
    el.className = 'qmark';
    el.textContent = mark;
    return el;
  }

  function addBadges(root) {
    replaceText(root, VALUE, badge);
  }

  function replaceText(root, pattern, build) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(node => {
      if (node.parentElement.closest('code')) return;
      const parts = node.nodeValue.split(pattern);
      if (parts.length < 2) return;
      node.replaceWith(...parts.map((part, i) => (i % 2 ? build(part) : document.createTextNode(part))));
    });
  }

  function badge(value) {
    const el = document.createElement('span');
    el.className = 'qhex';
    if (value[0] !== '#') {
      el.textContent = value;
      return el;
    }
    const sw = document.createElement('span');
    sw.className = 'qswatch';
    sw.textContent = '#';
    sw.style.background = value;
    el.append(sw, value.slice(1));
    return el;
  }

  /* ---------------- status ---------------- */

  const STATUSES = { fail: 'Fail', partial: 'Partly works', review: 'Needs review', pass: 'Pass', blocked: 'Not tested', cancelled: 'Cancelled' };
  const statusIcon = {};

  const statusOf = art => {
    const v = ((S && S.items) || {})[art.dataset.fid];
    return (v && STATUSES[v.status]) ? v.status : art.dataset.st0;
  };

  function initStatus() {
    Object.keys(STATUSES).forEach(st => {
      const svg = $(`.filterbar [data-st="${st}"] .sic`);
      if (svg) statusIcon[st] = svg.outerHTML;
    });
    $$('article[data-fid]').forEach(art => {
      const old = $('.badge', art);
      if (!old) return;
      art.dataset.st0 = art.dataset.st;
      const b = btn('', old.className);
      b.innerHTML = old.innerHTML;
      b.setAttribute('aria-haspopup', 'menu');
      b.addEventListener('click', e => { e.stopPropagation(); toggleStatusMenu(art, b); });
      old.replaceWith(b);
    });
  }

  function updateStatuses() {
    let changed = false;
    const count = {};
    $$('article[data-fid]').forEach(art => {
      const st = statusOf(art);
      count[st] = (count[st] || 0) + 1;
      const b = $('.badge', art);
      if (b) b.disabled = readOnly;
      if (art.dataset.st === st) return;
      art.dataset.st = st;
      changed = true;
      if (b) {
        b.className = 'badge s-' + st;
        b.innerHTML = (statusIcon[st] || '') + STATUSES[st];
      }
    });
    Object.keys(STATUSES).forEach(st => {
      const f = $(`.filterbar [data-st="${st}"]`);
      if (!f) return;
      f.lastChild.textContent = `${STATUSES[st]} ${count[st] || 0}`;
      if (st === 'cancelled') f.hidden = !count[st] && f.getAttribute('aria-pressed') !== 'true';
    });
    if (changed && window.qaApply) window.qaApply();
  }

  function toggleStatusMenu(art, badge) {
    if (openMenu && openMenu.btn === badge) return closeMenu(true);
    closeMenu();
    const cur = statusOf(art);
    const el = document.createElement('div');
    el.className = 'qmenu';
    el.setAttribute('role', 'menu');
    Object.keys(STATUSES).forEach(st => {
      const b = btn('', 'qmopt qpriopt');
      b.setAttribute('role', 'menuitemradio');
      b.setAttribute('aria-checked', String(st === cur));
      b.innerHTML = `<span class="badge s-${st}">${statusIcon[st] || ''}${STATUSES[st]}</span>${st === art.dataset.st0 ? '<span class="qpridef">default</span>' : ''}`;
      b.addEventListener('click', () => {
        closeMenu(true);
        QAState.setItem(art.dataset.fid, { status: st });
      });
      el.appendChild(b);
    });
    document.body.appendChild(el);
    openMenu = { el, card: null, btn: badge };
    badge.setAttribute('aria-expanded', 'true');
    const r = badge.getBoundingClientRect();
    el.style.top = r.bottom + 4 + 'px';
    el.style.left = Math.max(8, Math.min(window.innerWidth - el.offsetWidth - 8, r.left)) + 'px';
    ($('[aria-checked="true"]', el) || $('button', el)).focus();
  }

  /* ---------------- top bar ---------------- */

  function buildTopBar() {
    const host = $('.filterbar') || $('header.top') || document.body;
    // Card headers stick below the sticky top bar; keep the offset in sync with its height.
    const topBar = $('.filterbar'); // .top is display:contents; the filterbar is the sticky element
    if (topBar && window.ResizeObserver) {
      const setTop = () => document.documentElement.style.setProperty('--qtop-h', topBar.offsetHeight + 'px');
      new ResizeObserver(setTop).observe(topBar);
      setTop();
      // Mark headers that are pinned, so they can draw the card's top and side borders.
      let raf = 0;
      const markStuck = () => {
        raf = 0;
        const y = topBar.offsetHeight + 0.5;
        $$('main .card > header').forEach(h => {
          const r = h.getBoundingClientRect();
          h.classList.toggle('qstuck', r.top <= y && r.bottom > 0 && h.parentElement.getBoundingClientRect().top < r.top - 0.5);
        });
      };
      const queue = () => { if (!raf) raf = requestAnimationFrame(markStuck); };
      addEventListener('scroll', queue, { passive: true });
      addEventListener('resize', queue);
      queue();
    }
    const copy = document.createElement('span');
    copy.className = 'qcopy';
    copy.textContent = ` Copy: ${QAState.copy}` + (readOnly ? ' (read only)' : '');
    ($('header.top > p') || host).appendChild(copy);

    const hd = btn('', 'qbtn qtertiary');
    const syncHd = () => {
      hd.setAttribute('aria-pressed', String(hideDone));
      hd.innerHTML = (hideDone ? EYE_SVG : EYE_OFF_SVG) + '<span>' + (hideDone ? 'Show done' : 'Hide done') + '</span>';
    };
    try { hideDone = localStorage.getItem(HIDE_KEY) === '1'; } catch (e) {}
    syncHd();
    hd.addEventListener('click', () => {
      hideDone = !hideDone;
      syncHd();
      try { localStorage.setItem(HIDE_KEY, hideDone ? '1' : '0'); } catch (e) {}
      $$('article[data-fid]').forEach(updateCard);
    });
    host.insertBefore(hd, $('.count', host));

    const ex = btn('', 'qbtn qicon');
    ex.innerHTML = UPLOAD_SVG;
    ex.dataset.tip = 'Export state: download your checks, cancels and priorities as a JSON file. Use it as a backup or to send to an engineer.';
    ex.setAttribute('aria-label', 'Export state');
    ex.addEventListener('click', () => {
      const blob = new Blob([QAState.exportJson()], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `qa-state-${QAState.copy}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    });
    const io = $('#qio') || host;
    io.appendChild(ex);

    const im = btn('', 'qbtn qicon');
    im.innerHTML = DOWNLOAD_SVG;
    im.dataset.tip = 'Import state: load a saved JSON file. It replaces your current checks, cancels, priorities and highlights.';
    im.setAttribute('aria-label', 'Import state');
    const file = document.createElement('input');
    file.type = 'file';
    file.accept = 'application/json,.json';
    file.hidden = true;
    im.disabled = readOnly;
    im.addEventListener('click', () => file.click());
    file.addEventListener('change', async () => {
      const f = file.files[0];
      file.value = '';
      if (!f) return;
      try {
        await QAState.importJson(await f.text());
        note('Imported ' + f.name);
      } catch (err) {
        note('Import failed: ' + (err && err.message || err), true);
      }
    });
    io.append(im, file);

    const msg = document.createElement('span');
    msg.className = 'qnote';
    msg.setAttribute('role', 'status');
    host.appendChild(msg);
    function note(t, bad) {
      msg.textContent = t;
      msg.classList.toggle('bad', !!bad);
      clearTimeout(note.t);
      note.t = setTimeout(() => { msg.textContent = ''; }, 4000);
    }
  }

  function buildEmbedBanner() {
    const b = document.createElement('div');
    b.className = 'qembed';
    b.setAttribute('role', 'note');
    const published = !!(window.QA_CONFIG && window.QA_CONFIG.published);
    b.append(published
      ? 'Read-only view. To check or edit items, open the report in its own tab: '
      : 'Comment view. Proto shows the latest saved state. Check or edit items at ');
    const a = document.createElement('a');
    const local = published ? location.href.split('#')[0]
      : (window.QA_CONFIG && window.QA_CONFIG.localUrl) || 'http://127.0.0.1:4322/';
    a.href = local;
    a.target = '_blank';
    a.rel = 'noopener';
    a.textContent = local;
    b.appendChild(a);
    (document.querySelector('header.top') || document.body).appendChild(b);
  }

  function btn(label, cls) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = cls;
    b.textContent = label;
    return b;
  }

  (async () => {
    if (!window.QAState) { console.error('QAState missing'); return; }
    await QAState.ready;
    init();
  })();
})();

(() => {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'qtop';
  b.hidden = true;
  b.title = 'Back to top';
  b.setAttribute('aria-label', 'Back to top');
  b.innerHTML = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 13V3M3.5 7.5 8 3l4.5 4.5"/></svg>';
  b.addEventListener('click', () => {
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' });
  });
  addEventListener('scroll', () => { b.hidden = scrollY < 400; }, { passive: true });
  document.body.appendChild(b);
})();
