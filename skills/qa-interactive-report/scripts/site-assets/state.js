/* QAState: per (report, copy) state store. Server first, localStorage fallback, baked start. */
(function () {
  'use strict';
  var cfg = window.QA_CONFIG || {};
  var report = cfg.report || 'report';
  var NAME_RE = /^[a-z0-9-]{1,40}$/;
  var params = new URLSearchParams(location.search);
  var copy = (params.get('copy') || 'owner').toLowerCase();
  if (!NAME_RE.test(copy)) copy = 'owner';
  var embed = window.QA_EMBED === true || self.origin === 'null';
  var readOnly = embed || params.get('role') === 'viewer';
  var stateUrl = cfg.stateUrl ? String(cfg.stateUrl).replace(/\/+$/, '') : '';
  var remoteUrl = stateUrl ? stateUrl + '/' + encodeURIComponent(report) + '/' + encodeURIComponent(copy) : '';
  // publishId changes on each publish.py run, so a re-deploy starts viewers from the new baked state.
  var lsKey = 'qa:' + report + ':' + copy + (cfg.publishId ? ':' + cfg.publishId : '');
  var DEBOUNCE = 400, POLL = 5000, TIMEOUT = 3000;

  var state = empty();
  var mode = 'local'; // 'server' | 'local'
  var pending = []; // ops not yet confirmed by the server
  var saveTimer = null, saving = false, dirty = false;
  var listeners = [];

  function empty() {
    return { report: report, copy: copy, rev: 0, updated: null, items: {}, layers: {} };
  }
  function normalize(s) {
    s = s && typeof s === 'object' ? s : {};
    return {
      report: report, copy: copy,
      rev: typeof s.rev === 'number' ? s.rev : 0,
      updated: s.updated || null,
      items: s.items && typeof s.items === 'object' ? s.items : {},
      layers: s.layers && typeof s.layers === 'object' ? s.layers : {}
    };
  }
  function emit(change) {
    listeners.slice().forEach(function (fn) {
      try { fn(state, change); } catch (e) { console.error('QAState listener', e); }
    });
  }
  function setStatus(s) {
    if (api.status === s) return;
    api.status = s;
    window.dispatchEvent(new CustomEvent('qa:status', { detail: { status: s, mode: mode } }));
  }

  function fetchJson(url, opts) {
    var ctl = new AbortController();
    var t = setTimeout(function () { ctl.abort(); }, TIMEOUT);
    opts = Object.assign({ cache: 'no-store', signal: ctl.signal }, opts || {});
    return fetch(url, opts).then(function (r) {
      clearTimeout(t);
      return r;
    }, function (e) { clearTimeout(t); throw e; });
  }

  function readLocal() {
    try {
      var raw = localStorage.getItem(lsKey);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }
  function writeLocal() {
    try { localStorage.setItem(lsKey, JSON.stringify(state)); } catch (e) { /* quota or disabled */ }
  }
  function readBaked() {
    return fetchJson('state/' + encodeURIComponent(copy) + '.json').then(function (r) {
      return r.ok ? r.json() : null;
    }).catch(function () { return null; });
  }

  // ---- ops: pure functions on a state so they can be re-applied after a 409
  function applyOp(s, op) {
    if (op.t === 'item') {
      var items = Object.assign({}, s.items);
      items[op.id] = Object.assign({}, items[op.id], op.patch);
      return Object.assign({}, s, { items: items });
    }
    var layers = Object.assign({}, s.layers);
    if (op.t === 'layer') {
      layers[op.id] = Object.assign({}, layers[op.id], op.patch);
    } else if (op.t === 'remove') {
      if (layers[op.id] && layers[op.id].added) delete layers[op.id];
      else layers[op.id] = { deleted: true };
    }
    return Object.assign({}, s, { layers: layers });
  }

  function commit(op, change) {
    if (readOnly) return;
    state = applyOp(state, op);
    pending.push(op);
    schedule();
    emit(change);
  }

  // ---- saving
  function schedule() {
    dirty = true;
    writeLocal();
    setStatus('dirty');
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flush, DEBOUNCE);
  }

  function flush() {
    clearTimeout(saveTimer);
    if (!dirty) return Promise.resolve();
    if (mode !== 'server') {
      dirty = false; pending = [];
      writeLocal();
      setStatus('saved');
      return Promise.resolve();
    }
    if (saving) { saveTimer = setTimeout(flush, DEBOUNCE); return Promise.resolve(); }
    saving = true;
    var sent = pending.length;
    var body = JSON.stringify(state);
    setStatus('saving');
    return fetchJson(remoteUrl, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'If-Match': String(state.rev) },
      body: body
    }).then(function (r) {
      if (r.status === 409) return conflict();
      if (!r.ok) throw new Error('PUT ' + r.status);
      return r.json().then(function (j) {
        state = Object.assign({}, state, { rev: j.rev });
        pending = pending.slice(sent);
        dirty = pending.length > 0;
        writeLocal();
        setStatus(dirty ? 'dirty' : 'saved');
        if (dirty) { clearTimeout(saveTimer); saveTimer = setTimeout(flush, 0); }
      });
    }).catch(function () {
      // server went away: keep local copy, retry on next change or poll
      setStatus('offline');
      clearTimeout(saveTimer);
      saveTimer = setTimeout(flush, POLL);
    }).then(function () { saving = false; });
  }

  // 409: take the server version, re-apply our unsaved ops, save again
  function conflict() {
    return fetchJson(remoteUrl).then(function (r) { return r.json(); }).then(function (remote) {
      var s = normalize(remote);
      pending.forEach(function (op) { s = applyOp(s, op); });
      state = s;
      writeLocal();
      emit({ type: 'remote', id: null });
      clearTimeout(saveTimer);
      saveTimer = setTimeout(flush, 0);
    });
  }

  // ---- polling for remote changes
  function poll() {
    if (mode !== 'server' || dirty || saving) return;
    fetchJson(remoteUrl).then(function (r) { return r.ok ? r.json() : null; }).then(function (remote) {
      if (!remote || dirty || saving) return;
      if (typeof remote.rev === 'number' && remote.rev > state.rev) {
        state = normalize(remote);
        writeLocal();
        emit({ type: 'remote', id: null });
      }
      if (api.status === 'offline') setStatus('saved');
    }).catch(function () { /* stay on current state */ });
  }

  // other tab in local mode
  window.addEventListener('storage', function (e) {
    if (e.key !== lsKey || mode !== 'local' || !e.newValue) return;
    try {
      state = normalize(JSON.parse(e.newValue));
      emit({ type: 'remote', id: null });
    } catch (err) { /* ignore */ }
  });
  window.addEventListener('pagehide', function () {
    if (dirty && mode === 'server') {
      try {
        fetch(remoteUrl, { method: 'PUT', keepalive: true,
          headers: { 'Content-Type': 'application/json', 'If-Match': String(state.rev) },
          body: JSON.stringify(state) });
      } catch (e) { /* best effort */ }
    }
  });

  // ---- load
  function load() {
    if (embed) {
      mode = 'local';
      if (window.QA_BAKED) state = normalize(window.QA_BAKED);
      setStatus('local');
      return Promise.resolve();
    }
    var fromServer = remoteUrl
      ? fetchJson(remoteUrl).then(function (r) { if (!r.ok) throw new Error('GET ' + r.status); return r.json(); })
      : Promise.reject(new Error('no server'));
    return fromServer.then(function (remote) {
      mode = 'server';
      state = normalize(remote);
      if (state.rev === 0 && !Object.keys(state.items).length && !Object.keys(state.layers).length) {
        return readBaked().then(function (b) {
          if (b) state = Object.assign(normalize(b), { rev: 0 });
        });
      }
    }, function () {
      mode = 'local';
      var local = readLocal();
      if (local) { state = normalize(local); return; }
      return readBaked().then(function (b) { if (b) state = Object.assign(normalize(b), { rev: 0 }); });
    }).then(function () {
      setStatus(mode === 'server' ? 'saved' : 'local');
      setInterval(poll, POLL);
    });
  }

  function importJson(str) {
    var j = JSON.parse(str);
    if (!j || typeof j !== 'object' || (j.items && typeof j.items !== 'object') ||
        (j.layers && typeof j.layers !== 'object')) throw new Error('Not a QA state file');
    if (readOnly) return;
    state = Object.assign({}, state, { items: j.items || {}, layers: j.layers || {} });
    pending = [];
    schedule();
    emit({ type: 'import', id: null });
  }

  var api = {
    copy: copy,
    report: report,
    readOnly: readOnly,
    embed: embed,
    status: 'loading',
    get mode() { return mode; },
    ready: null,
    get: function () { return state; },
    item: function (id) {
      var v = state.items[id] || {};
      return { checked: !!v.checked, cancelled: !!v.cancelled, at: v.at };
    },
    setItem: function (id, patch) {
      commit({ t: 'item', id: id, patch: patch }, { type: 'item', id: id });
    },
    setLayer: function (id, patch) {
      commit({ t: 'layer', id: id, patch: patch }, { type: 'layer', id: id });
    },
    removeLayer: function (id) {
      commit({ t: 'remove', id: id }, { type: 'layer', id: id });
    },
    on: function (fn) {
      listeners.push(fn);
      return function () { listeners = listeners.filter(function (f) { return f !== fn; }); };
    },
    exportJson: function () { return JSON.stringify(state, null, 2); },
    importJson: importJson,
    flush: flush
  };
  api.ready = load();
  window.QAState = api;
})();
