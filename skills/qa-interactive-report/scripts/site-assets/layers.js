/* QALayers: highlight layers (rect + label, free text) with an in-page editor. */
(function () {
  'use strict';
  var QS = window.QAState;
  if (!QS) {
    var mem = { layers: {}, items: {} };
    QS = {
      ready: Promise.resolve(), readOnly: false,
      get: function () { return mem; }, item: function () { return {}; },
      on: function () { return function () {}; },
      setLayer: function (id, p) { mem.layers[id] = Object.assign({}, mem.layers[id], p); },
      removeLayer: function (id) { delete mem.layers[id]; }
    };
  }

  var KINDS = ['bad', 'good', 'fix'];
  var KIND_NAMES = { bad: 'Problem', good: 'Good', fix: 'Fix' };
  var TIPPOS = ['down', 'up', 'side'];
  var TIPPOS_NAMES = { down: 'below', up: 'above', side: 'right' };
  var KEYS = ['view', 'type', 'kind', 'x', 'y', 'w', 'h', 'label', 'links', 'tipPos', 'strike', 'hidden'];

  var views = {};      // key -> {el, bar, btn, editing}
  var defs = {};       // id -> default layer from the markup
  var live = {};       // id -> {el, tip, l}
  var selected = null;
  var busy = false;
  var hotKey = null;

  /* Desired views show the target state, so every highlight there is blue (fix). */
  function isDesired(key) { return /-desired$/.test(key || ''); }
  /* Labels never carry a marker number ("1 From master to" -> "From master to"). A bare value such as "8" stays. */
  function cleanLabel(s) { return String(s || '').replace(/^\s*\d+(?:-\d+)?\s+(?=\S)/, ''); }
  function normalize(l) {
    if (isDesired(l.view)) l.kind = 'fix';
    l.label = cleanLabel(l.label);
    return l;
  }
  function sameMark(a, b) {
    return a.view === b.view && a.type === b.type && a.label === b.label &&
      Math.abs(a.x - b.x) < 1.5 && Math.abs(a.y - b.y) < 1.5 && Math.abs((a.w || 0) - (b.w || 0)) < 1.5 && Math.abs((a.h || 0) - (b.h || 0)) < 1.5;
  }

  function r2(n) { return Math.round(n * 100) / 100; }
  function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }
  function split(s) { return (s || '').split(/\s+/).filter(Boolean); }
  function inDialog(el) { return !!el.closest('dialog'); }

  /* ---------------- views and defaults ---------------- */

  function collect() {
    var n = 0;
    document.querySelectorAll('.view').forEach(function (v) {
      if (inDialog(v)) return;
      var key = v.dataset.view;
      if (!key) {
        var art = v.closest('article');
        key = (art ? art.id : 'v') + '-v' + (n++);
        v.dataset.view = key;
      }
      if (views[key]) return;
      views[key] = { key: key, el: v, editing: false };
      v.querySelectorAll('.box[data-layer]').forEach(function (b) {
        var id = b.dataset.layer;
        var tip = v.querySelector('[data-layer-tip="' + id + '"]');
        var tc = tip ? tip.className : '';
        defs[id] = {
          id: id, view: key, type: 'rect',
          kind: KINDS.filter(function (k) { return b.classList.contains(k); })[0] || (b.classList.contains('info') ? 'fix' : 'bad'),
          strike: b.classList.contains('strike'),
          x: parseFloat(b.style.left), y: parseFloat(b.style.top),
          w: parseFloat(b.style.width), h: parseFloat(b.style.height),
          label: tip ? tip.textContent : '',
          tipPos: /\bup\b/.test(tc) ? 'up' : /\bside\b/.test(tc) ? 'side' : 'down',
          links: split(b.dataset.links), hidden: false
        };
        if (tip) tip.remove();
        b.remove();
      });
      v.querySelectorAll('.tip[data-layer-tip]').forEach(function (t) {
        var id = t.dataset.layerTip;
        if (defs[id]) return;
        defs[id] = {
          id: id, view: key, type: 'text',
          kind: KINDS.filter(function (k) { return t.classList.contains(k); })[0] || 'fix',
          x: clamp(parseFloat(t.style.left) - 15, 0, 70), y: parseFloat(t.style.top) || 10, w: 30, h: 0,
          label: t.textContent, links: split(t.dataset.links), hidden: false
        };
        t.remove();
      });
    });
  }

  function effective() {
    var st = (QS.get() || {}).layers || {};
    var out = [];
    Object.keys(defs).forEach(function (id) {
      var s = st[id];
      if (s && s.deleted) return;
      var l = Object.assign({}, defs[id]);
      if (s) KEYS.forEach(function (k) { if (s[k] !== undefined && k !== 'view' && k !== 'type') l[k] = s[k]; });
      out.push(normalize(l));
    });
    Object.keys(st).forEach(function (id) {
      var s = st[id];
      if (defs[id] || !s || s.deleted || !s.added || !views[s.view]) return;
      out.push(normalize(Object.assign({ id: id, type: 'rect', kind: 'fix', links: [], label: '', tipPos: 'down', hidden: false }, s)));
    });
    /* Drop exact duplicates (same view, place and label), keep the first. */
    return out.filter(function (l, i) { return !out.slice(0, i).some(function (o) { return sameMark(o, l); }); });
  }

  function linksHidden(l) {
    return l.links && l.links.length > 0 && l.links.every(function (id) { return window.QAResolved ? window.QAResolved(id) : QS.item(id).cancelled; });
  }

  /* ---------------- rendering ---------------- */

  function build(l) {
    var el = document.createElement('span');
    el.id = l.id;
    el.dataset.layer = l.id;
    var rec = { el: el, tip: null, l: l };
    if (l.type === 'rect') {
      var tip = document.createElement('span');
      tip.dataset.layerTip = l.id;
      el.appendChild(tip);
      rec.tip = tip;
    }
    views[l.view].el.appendChild(el);
    return rec;
  }

  function paint(rec, l) {
    var el = rec.el, tip = rec.tip;
    rec.l = l;
    el.dataset.links = l.links.join(' ');
    el.classList.toggle('qsel', selected === l.id);
    el.classList.toggle('qhid', !!l.hidden || linksHidden(l));
    KINDS.concat('info').forEach(function (k) { el.classList.toggle(k, l.kind === k); });
    el.style.left = l.x + '%';
    el.style.top = l.y + '%';
    var editingTip = (tip || el).dataset.editing;
    if (l.type === 'rect') {
      el.className = 'box qlayer ' + l.kind + (l.strike ? ' strike' : '') +
        (selected === l.id ? ' qsel' : '') + (el.classList.contains('qhid') ? ' qhid' : '') +
        (el.classList.contains('qlink-hot') ? ' qlink-hot' : '');
      el.style.width = l.w + '%';
      el.style.height = l.h + '%';
      tip.className = 'tip ' + l.kind + ' ' + (l.tipPos || 'down');
      if (!editingTip) tip.textContent = l.label || '';
    } else {
      el.className = 'tip qlayer qfree ' + l.kind + (selected === l.id ? ' qsel' : '') +
        (el.classList.contains('qhid') ? ' qhid' : '') + (el.classList.contains('qlink-hot') ? ' qlink-hot' : '');
      el.style.width = l.w + '%';
      if (!editingTip) {
        if (el.firstChild && el.firstChild.nodeType === 3) el.firstChild.nodeValue = l.label || '';
        else el.insertBefore(document.createTextNode(l.label || ''), el.firstChild);
      }
    }
    syncHandles(rec);
  }

  function syncHandles(rec) {
    var want = selected === rec.l.id && views[rec.l.view].editing;
    var have = rec.el.querySelectorAll('.qhandle');
    if (!want) { have.forEach(function (h) { h.remove(); }); return; }
    if (have.length) return;
    (rec.l.type === 'rect' ? ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'] : ['w', 'e']).forEach(function (d) {
      var h = document.createElement('i');
      h.className = 'qhandle';
      h.dataset.h = d;
      rec.el.appendChild(h);
    });
  }

  function sync() {
    if (busy) return;
    var all = effective();
    var seen = {};
    all.forEach(function (l) {
      seen[l.id] = true;
      var rec = live[l.id];
      if (!rec || rec.el.parentNode !== views[l.view].el) {
        if (rec) rec.el.remove();
        rec = live[l.id] = build(l);
      }
      paint(rec, l);
    });
    Object.keys(live).forEach(function (id) {
      if (!seen[id]) { live[id].el.remove(); delete live[id]; if (selected === id) selected = null; }
    });
    var areas = all.map(function (l) { return l.type === 'rect' ? l.w * l.h : 0; });
    var order = all.map(function (l, i) { return i; }).sort(function (a, b) { return areas[b] - areas[a]; });
    order.forEach(function (i, rank) { live[all[i].id].el.style.zIndex = 10 + rank; });
    if (selected && live[selected]) live[selected].el.style.zIndex = 1000;
    Object.keys(views).forEach(updateBar);
    refreshClones();
  }

  /* ---------------- persistence ---------------- */

  function persist(l) {
    var patch = {};
    KEYS.forEach(function (k) { if (l[k] !== undefined) patch[k] = l[k]; });
    if (l.added) patch.added = true;
    QS.setLayer(l.id, patch);
  }

  function update(id, change) {
    var rec = live[id];
    if (!rec) return;
    var l = Object.assign({}, rec.l, change);
    persist(l);
    sync();
  }

  /* ---------------- edit mode ---------------- */

  function isEditing(key) { return !!(views[key] && views[key].editing); }

  function setEditing(key, on) {
    var v = views[key];
    if (QS.readOnly) return;
    v.editing = on;
    v.el.classList.toggle('qediting', on);
    v.btn.setAttribute('aria-pressed', String(on));
    if (on) {
      Object.keys(views).forEach(function (k) { if (k !== key && views[k].editing) setEditing(k, false); });
    } else if (selected && live[selected] && live[selected].l.view === key) {
      selected = null;
    }
    closePop();
    sync();
  }

  function select(id) {
    selected = id;
    Object.keys(live).forEach(function (k) {
      live[k].el.classList.toggle('qsel', k === id);
      syncHandles(live[k]);
      live[k].el.style.zIndex = k === id ? 1000 : live[k].el.style.zIndex;
    });
    Object.keys(views).forEach(updateBar);
  }

  function setupView(key) {
    var v = views[key];
    if (QS.readOnly) return;
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'qedit-btn';
    btn.setAttribute('aria-label', 'Edit highlights');
    btn.setAttribute('aria-pressed', 'false');
    btn.title = 'Edit highlights';
    btn.innerHTML = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M3 17.25V21h3.75L17.8 9.94l-3.75-3.75L3 17.25Zm17.7-10.2a1 1 0 0 0 0-1.4l-2.35-2.35a1 1 0 0 0-1.4 0l-1.84 1.83 3.75 3.75 1.84-1.83Z" fill="currentColor"/></svg>';
    btn.addEventListener('click', function (e) { e.stopPropagation(); setEditing(key, !v.editing); });
    v.el.appendChild(btn);
    v.btn = btn;
    var bar = document.createElement('div');
    bar.className = 'qbar';
    bar.hidden = true;
    bar.innerHTML =
      '<button type="button" class="qbtn qicon" data-a="rect" data-tip="Add rectangle (R)" aria-label="Add rectangle (R)" aria-keyshortcuts="R"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" aria-hidden="true"><rect x="3.75" y="5.75" width="16.5" height="12.5" rx="2" stroke="currentColor" stroke-width="1.5"/></svg></button>' +
      '<button type="button" class="qbtn qicon" data-a="text" data-tip="Add text (T)" aria-label="Add text (T)" aria-keyshortcuts="T"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" aria-hidden="true"><path d="M16.501 4.05c.409 0 .754 0 1.036.02.29.02.568.063.84.175a2.55 2.55 0 0 1 1.38 1.38c.112.272.155.55.175.84.019.282.02.627.02 1.036a.75.75 0 0 1-1.5 0c0-.43-.002-.714-.016-.934-.015-.212-.04-.309-.065-.368a1.05 1.05 0 0 0-.568-.568c-.059-.024-.156-.05-.368-.065-.22-.015-.505-.015-.934-.015H12.75v12.898h1.951a.75.75 0 0 1 0 1.5H12.04l-.039.002-.038-.002H9.3a.75.75 0 0 1 0-1.5h1.949V5.551H7.501c-.43 0-.714 0-.934.015-.212.015-.309.04-.368.065a1.05 1.05 0 0 0-.568.568c-.024.059-.05.156-.065.368a15.3 15.3 0 0 0-.015.934.75.75 0 0 1-1.5 0c0-.41 0-.754.018-1.036.02-.29.063-.568.176-.84a2.55 2.55 0 0 1 1.38-1.38c.272-.113.55-.156.84-.176.282-.019.627-.018 1.036-.018h9Z" fill="currentColor" /></svg></button>' +
      '<span class="qsep"></span>' +
      KINDS.map(function (k) { return '<button type="button" class="qbtn qkind ' + k + '" data-kind="' + k + '" aria-pressed="false" title="' + KIND_NAMES[k] + '"><i></i>' + KIND_NAMES[k] + '</button>'; }).join('') +
      '<span class="qsep"></span>' +
      '<button type="button" class="qbtn" data-a="tippos">Label: below</button>' +
      '<button type="button" class="qbtn" data-a="link">Link to...</button>' +
      '<button type="button" class="qbtn qicon" data-a="del" data-tip="Delete (D or Delete)" aria-label="Delete (D or Delete)" aria-keyshortcuts="D Delete"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" aria-hidden="true"><path d="M10.049 10.55a.75.75 0 0 1 .75.75v4.5a.75.75 0 0 1-1.5 0v-4.5a.75.75 0 0 1 .75-.75ZM13.65 10.55a.75.75 0 0 1 .75.75v4.5a.75.75 0 0 1-1.5 0v-4.5a.75.75 0 0 1 .75-.75Z" fill="currentColor" /><path fill-rule="evenodd" clip-rule="evenodd" d="M12.57 2c.492 0 .906 0 1.243.027.347.029.679.09.995.251.48.245.87.635 1.114 1.115.16.315.223.647.25.994.028.33.028.734.028 1.213h3.75a.75.75 0 0 1 0 1.5h-1.052v9.33c0 .743.001 1.346-.039 1.834-.04.496-.127.94-.337 1.352a3.452 3.452 0 0 1-1.507 1.508c-.412.21-.855.295-1.352.336-.488.04-1.09.04-1.834.04H9.87c-.744 0-1.347 0-1.835-.04-.496-.04-.94-.126-1.351-.336a3.45 3.45 0 0 1-1.508-1.508c-.21-.412-.297-.856-.337-1.352-.04-.488-.04-1.09-.04-1.834V7.1H3.75a.75.75 0 0 1 0-1.5H7.5c0-.479 0-.882.027-1.213.029-.347.09-.679.251-.994a2.55 2.55 0 0 1 1.115-1.115c.315-.16.647-.222.994-.25C10.225 2 10.638 2 11.13 2h1.44ZM6.3 7.1v9.33c0 .768 0 1.3.034 1.712.033.403.094.627.179.793.187.366.484.665.851.852.166.084.39.145.793.178.413.034.945.035 1.713.035h3.96c.768 0 1.3-.002 1.712-.035.404-.033.628-.094.793-.178.367-.187.666-.485.852-.852.085-.166.145-.39.178-.793.034-.413.034-.944.034-1.712V7.1h-11.1Zm4.83-3.6c-.515 0-.858.001-1.12.022-.254.021-.367.057-.436.092a1.05 1.05 0 0 0-.459.46c-.035.068-.07.181-.092.435C9.002 4.766 9 5.1 9 5.599h5.7c0-.499-.001-.833-.022-1.09-.021-.254-.057-.367-.092-.436a1.05 1.05 0 0 0-.459-.459c-.07-.035-.182-.07-.436-.092a15.356 15.356 0 0 0-1.12-.022H11.13Z" fill="currentColor" /></svg></button>' +
      '<span class="qgrow"></span>' +
      '<button type="button" class="qbtn" data-a="done" data-tip="Done (Enter)" aria-keyshortcuts="Enter">Done</button>';
    v.el.insertAdjacentElement('afterend', bar);
    v.bar = bar;
    bar.addEventListener('click', function (e) { barClick(key, e); });

    v.el.addEventListener('pointerdown', function (e) { viewDown(key, e); });
    v.el.addEventListener('dblclick', function (e) {
      if (!v.editing) return;
      var el = e.target.closest('.qlayer');
      if (el) editLabel(el.dataset.layer);
    });
    v.el.addEventListener('click', function (e) {
      if (v.editing) { e.stopPropagation(); e.preventDefault(); }
    }, true);
  }

  function updateBar(key) {
    var v = views[key];
    if (!v || !v.bar) return;
    v.bar.hidden = !v.editing;
    if (!v.editing) return;
    var rec = selected && live[selected] && live[selected].l.view === key ? live[selected] : null;
    v.bar.querySelectorAll('[data-kind]').forEach(function (b) {
      b.hidden = isDesired(key);
      b.disabled = !rec;
      b.setAttribute('aria-pressed', String(!!rec && rec.l.kind === b.dataset.kind));
    });
    ['del', 'link'].forEach(function (a) { v.bar.querySelector('[data-a="' + a + '"]').disabled = !rec; });
    var tp = v.bar.querySelector('[data-a="tippos"]');
    tp.disabled = !rec || rec.l.type !== 'rect';
    tp.textContent = 'Label: ' + TIPPOS_NAMES[rec && rec.l.tipPos || 'down'];
  }

  function nextId(key) {
    var art = views[key].el.closest('article');
    var base = (art ? art.id : key) + '-u';
    var st = (QS.get() || {}).layers || {};
    var max = 0;
    Object.keys(st).concat(Object.keys(defs)).forEach(function (id) {
      if (id.indexOf(base) === 0) max = Math.max(max, parseInt(id.slice(base.length), 10) || 0);
    });
    return base + (max + 1);
  }

  function addLayer(key, type) {
    var cur = selected && live[selected] ? live[selected].l.kind : null;
    var kind = cur || (/-app$/.test(key) ? 'bad' : 'fix');
    var links = [];
    var art = views[key].el.closest('article');
    if (/-app$/.test(key) && art) {
      links = Array.prototype.map.call(art.querySelectorAll('.qi[data-kind="cur"]'), function (c) { return c.dataset.item; });
    }
    var l = {
      id: nextId(key), view: key, type: type, kind: kind, added: true, links: links, hidden: false,
      x: type === 'rect' ? 30 : 35, y: type === 'rect' ? 30 : 40, w: type === 'rect' ? 30 : 30,
      h: type === 'rect' ? 20 : 0, label: type === 'rect' ? '' : 'Text', tipPos: 'down'
    };
    persist(l);
    selected = l.id;
    sync();
    if (type === 'text') editLabel(l.id);
  }

  function removeSelected() {
    if (!selected) return;
    var id = selected;
    selected = null;
    QS.removeLayer(id);
    sync();
  }

  function barClick(key, e) {
    var b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.kind && selected) { update(selected, { kind: b.dataset.kind }); return; }
    var a = b.dataset.a;
    if (a === 'rect' || a === 'text') addLayer(key, a);
    else if (a === 'del') removeSelected();
    else if (a === 'done') setEditing(key, false);
    else if (a === 'tippos' && selected) {
      var cur = live[selected].l.tipPos || 'down';
      update(selected, { tipPos: TIPPOS[(TIPPOS.indexOf(cur) + 1) % TIPPOS.length] });
    } else if (a === 'link' && selected) openPop(key, b);
  }

  /* ---------------- drag and resize ---------------- */

  function viewDown(key, e) {
    var v = views[key];
    if (!v.editing || e.button !== 0) return;
    if (e.target.closest('.qedit-btn')) return;
    var el = e.target.closest('.qlayer');
    if (!el) { select(null); return; }
    if ((el.querySelector('[data-editing]') || el).dataset.editing || e.target.dataset.editing) return;
    var id = el.dataset.layer;
    select(id);
    var h = e.target.classList.contains('qhandle') ? e.target.dataset.h : null;
    var start = Object.assign({}, live[id].l);
    var box = v.el.getBoundingClientRect();
    var sx = e.clientX, sy = e.clientY, moved = false;
    var cur = Object.assign({}, start);
    e.preventDefault();
    busy = true;

    function move(ev) {
      var dx = (ev.clientX - sx) / box.width * 100;
      var dy = (ev.clientY - sy) / box.height * 100;
      if (Math.abs(ev.clientX - sx) + Math.abs(ev.clientY - sy) > 2) moved = true;
      if (!moved) return;
      var n = Object.assign({}, start);
      var isRect = start.type === 'rect';
      var minW = 2, minH = 2;
      if (!h) {
        n.x = clamp(start.x + dx, 0, 100 - n.w);
        n.y = clamp(start.y + dy, 0, isRect ? 100 - n.h : 96);
      } else {
        if (h.indexOf('e') >= 0) n.w = clamp(start.w + dx, minW, 100 - start.x);
        if (h.indexOf('w') >= 0) {
          var nx = clamp(start.x + dx, 0, start.x + start.w - minW);
          n.w = start.w + (start.x - nx);
          n.x = nx;
        }
        if (isRect && h.indexOf('s') >= 0) n.h = clamp(start.h + dy, minH, 100 - start.y);
        if (isRect && h.indexOf('n') >= 0) {
          var ny = clamp(start.y + dy, 0, start.y + start.h - minH);
          n.h = start.h + (start.y - ny);
          n.y = ny;
        }
      }
      ['x', 'y', 'w', 'h'].forEach(function (k) { n[k] = r2(n[k]); });
      cur = n;
      el.style.left = n.x + '%';
      el.style.top = n.y + '%';
      el.style.width = n.w + '%';
      if (isRect) el.style.height = n.h + '%';
    }
    function up() {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      busy = false;
      if (moved) persist(cur);
      sync();
    }
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  }

  /* ---------------- label editing ---------------- */

  function editLabel(id) {
    var rec = live[id];
    if (!rec) return;
    var t = rec.tip || rec.el;
    if (t.dataset.editing) return;
    t.dataset.editing = '1';
    var before = rec.l.label || '';
    if (rec.l.type === 'text') rec.el.querySelectorAll('.qhandle').forEach(function (h) { h.remove(); });
    t.contentEditable = 'plaintext-only';
    if (t.contentEditable !== 'plaintext-only') t.contentEditable = 'true';
    t.focus();
    var rng = document.createRange();
    rng.selectNodeContents(t);
    var sel = getSelection();
    sel.removeAllRanges();
    sel.addRange(rng);
    var done = false;
    function finish(save) {
      if (done) return;
      done = true;
      var text = t.textContent.replace(/\s+/g, ' ').trim();
      t.removeEventListener('blur', onBlur);
      t.removeEventListener('keydown', onKey);
      t.removeAttribute('contenteditable');
      delete t.dataset.editing;
      if (save && (text || rec.l.type === 'rect')) update(id, { label: text });
      else { t.textContent = before; sync(); }
    }
    function onBlur() { finish(true); }
    function onKey(e) {
      e.stopPropagation();
      if (e.key === 'Enter') { e.preventDefault(); finish(true); }
      else if (e.key === 'Escape') { e.preventDefault(); finish(false); }
    }
    t.addEventListener('blur', onBlur);
    t.addEventListener('keydown', onKey);
  }

  /* ---------------- link picker ---------------- */

  var pop = null;
  function closePop() { if (pop) { pop.remove(); pop = null; } }

  function openPop(key, anchor) {
    closePop();
    var rec = live[selected];
    var art = views[key].el.closest('article');
    if (!rec || !art) return;
    pop = document.createElement('div');
    pop.className = 'qlinkpop';
    pop.setAttribute('role', 'group');
    pop.setAttribute('aria-label', 'Link highlight to items');
    art.querySelectorAll('.qi[data-item]').forEach(function (li) {
      var id = li.dataset.item;
      var lab = document.createElement('label');
      var cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = rec.l.links.indexOf(id) >= 0;
      cb.addEventListener('change', function () {
        var cl = live[selected].l.links.filter(function (x) { return x !== id; });
        if (cb.checked) cl.push(id);
        update(selected, { links: cl });
      });
      var sp = document.createElement('span');
      var txt = (li.querySelector('.qtext') || li).textContent.trim();
      sp.textContent = (li.dataset.kind === 'cur' ? 'Current: ' : '') + txt;
      sp.title = txt;
      lab.append(cb, sp);
      pop.appendChild(lab);
    });
    var bar = views[key].bar;
    bar.style.position = 'relative';
    bar.appendChild(pop);
    pop.style.left = Math.min(anchor.offsetLeft, Math.max(0, bar.clientWidth - 320)) + 'px';
  }

  document.addEventListener('pointerdown', function (e) {
    if (pop && !e.target.closest('.qlinkpop') && !e.target.closest('[data-a="link"]')) closePop();
  }, true);

  document.addEventListener('keydown', function (e) {
    var t = e.target;
    var ed = Object.keys(views).filter(function (k) { return views[k].editing; })[0];
    if (e.key === 'Escape') {
      if (pop) { closePop(); return; }
      if (ed && !(t && t.isContentEditable)) { if (selected) select(null); else setEditing(ed, false); }
      return;
    }
    if (!ed || QS.readOnly || e.defaultPrevented || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    if (document.querySelector('dialog[open], .qmenu')) return;
    var key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (key === 'r' || key === 't') {
      e.preventDefault();
      addLayer(ed, key === 'r' ? 'rect' : 'text');
    } else if ((key === 'd' || key === 'Delete' || key === 'Backspace') && selected && live[selected] && live[selected].l.view === ed) {
      e.preventDefault();
      removeSelected();
    } else if (key === 'Enter') {
      if (t.closest && t.closest('button, a, summary') && !t.closest('.qbar, .view')) return;
      e.preventDefault();
      setEditing(ed, false);
    }
  });

  /* ---------------- hover linking ---------------- */

  function setHot(layerIds, itemIds, key) {
    if (key === hotKey) return;
    hotKey = key;
    document.querySelectorAll('.qlink-hot').forEach(function (n) { n.classList.remove('qlink-hot'); });
    layerIds.forEach(function (id) { if (live[id]) live[id].el.classList.add('qlink-hot'); });
    itemIds.forEach(function (id) {
      var n = document.querySelector('.qi[data-item="' + id + '"]');
      if (n) n.classList.add('qlink-hot');
    });
  }

  document.addEventListener('mouseover', function (e) {
    var t = e.target;
    if (!t.closest || inDialog(t)) return setHot([], [], null);
    var li = t.closest('.qi[data-item]');
    if (li) {
      var id = li.dataset.item;
      return setHot(Object.keys(live).filter(function (k) { return live[k].l.links.indexOf(id) >= 0; }), [], 'i:' + id);
    }
    var ly = t.closest('.qlayer');
    if (ly && live[ly.dataset.layer]) {
      var rec = live[ly.dataset.layer];
      return setHot([], rec.l.links, 'l:' + rec.l.id);
    }
    setHot([], [], null);
  });

  /* ---------------- zoom dialog clones ---------------- */

  function cleanClone(root) {
    root.querySelectorAll('.qedit-btn,.qhandle').forEach(function (n) { n.remove(); });
    root.querySelectorAll('[id]').forEach(function (n) { n.removeAttribute('id'); });
    root.querySelectorAll('[contenteditable]').forEach(function (n) { n.removeAttribute('contenteditable'); });
    root.querySelectorAll('.qsel,.qediting,.qlink-hot').forEach(function (n) { n.classList.remove('qsel', 'qediting', 'qlink-hot'); });
  }

  function refreshClones() {
    document.querySelectorAll('dialog.zoom .view').forEach(function (cv) {
      var src = views[cv.dataset.view];
      if (!src) return;
      cv.querySelectorAll('.qlayer').forEach(function (n) { n.remove(); });
      src.el.querySelectorAll(':scope > .qlayer').forEach(function (n) {
        var c = n.cloneNode(true);
        cleanClone(c);
        c.removeAttribute('id');
        c.classList.remove('qsel', 'qlink-hot');
        cv.appendChild(c);
      });
    });
  }

  function watchDialog(d) {
    new MutationObserver(function () {
      d.querySelectorAll('.view').forEach(cleanClone);
    }).observe(d, { childList: true, subtree: true });
  }

  new MutationObserver(function (muts) {
    muts.forEach(function (m) {
      m.addedNodes.forEach(function (n) {
        if (n.nodeType === 1 && n.matches('dialog.zoom')) watchDialog(n);
      });
    });
  }).observe(document.body, { childList: true });
  document.querySelectorAll('dialog.zoom').forEach(watchDialog);

  /* ---------------- boot ---------------- */

  function forwardClick(e) {
    var ly = e.target.closest && e.target.closest('.qlayer');
    if (!ly || inDialog(ly)) return;
    var v = ly.closest('.view');
    if (!v || v.classList.contains('qediting')) return;
    var img = v.querySelector('img');
    if (img) img.click();
  }
  document.addEventListener('click', forwardClick);

  /* Marks scale with the image. Scale 1 = the image at its full-screen (zoom dialog) width,
     where labels are 14px. A card image at 40% of that width gets 40% labels. */
  function fullWidth(v) {
    var w = v.clientWidth, h = v.clientHeight;
    return Math.min(window.innerWidth * 0.84, (window.innerHeight * 0.92 - 56) * (w / h));
  }
  function scaleView(v) {
    var w = v.clientWidth, h = v.clientHeight;
    if (!w || !h) return;
    var s = inDialog(v) ? 1 : Math.min(1, w / fullWidth(v));
    v.style.setProperty('--qs', s.toFixed(4));
  }
  function scaleAll() { document.querySelectorAll('.view').forEach(scaleView); }
  if (window.ResizeObserver) {
    var ro = new ResizeObserver(function (es) { es.forEach(function (e) { scaleView(e.target); }); });
    document.querySelectorAll('.view').forEach(function (v) { ro.observe(v); });
    new MutationObserver(function (ms) {
      ms.forEach(function (m) { m.addedNodes.forEach(function (n) {
        if (n.nodeType !== 1) return;
        (n.matches('.view') ? [n] : Array.prototype.slice.call(n.querySelectorAll('.view'))).forEach(function (v) { ro.observe(v); });
      }); });
    }).observe(document.body, { childList: true, subtree: true });
  }
  window.addEventListener('resize', scaleAll);
  scaleAll();

  collect();
  Object.keys(views).forEach(setupView);
  sync();
  window.QALayers = { refresh: sync, select: select };
  QS.ready.then(sync);
  QS.on(function () { sync(); });
})();
