import datetime, html, json, os, re, shutil, struct, sys

QA = os.getcwd()
HERE = os.path.dirname(os.path.abspath(__file__))
REF = open(os.path.join(HERE, 'report-template.html')).read()
SITE = os.path.join(QA, 'site')
OUT = os.path.join(SITE, 'index.html')
CFG = json.load(open(os.path.join(QA, 'report.config.json')))
try:
    LINKS = json.load(open(os.path.join(QA, 'links.json')))
except (OSError, ValueError):
    LINKS = {}
REPORT_ID = CFG['report']
PORT = int(CFG.get('port', 4322))
LAYERS = []
try:
    CUR_SPLIT = json.load(open(os.path.join(QA, 'current_split.json')))
except (OSError, ValueError):
    CUR_SPLIT = {}
CURS = {}
N_DES = {}
STATUS_ALIAS = {'partly': 'partial', 'not tested': 'blocked', 'needs review': 'review'}


def cur_points(f, n_desired):
    cur = f.get('current')
    if isinstance(cur, list) and cur and all(isinstance(x, str) for x in cur):
        if len(cur) == n_desired or not n_desired:
            return cur
        print('warn: %s has %d current and %d desired items' % (f['id'], len(cur), n_desired), file=sys.stderr)
        return [' '.join(cur)]
    pts = CUR_SPLIT.get(f['id'])
    if isinstance(pts, list) and len(pts) == n_desired and n_desired and all(isinstance(x, str) for x in pts):
        return pts
    return [f.get('current') or '']


def remap_links(fid, links):
    n = len(CURS.get(fid) or [1])
    cid = fid + '-c'
    if cid not in links:
        return links
    ds = [int(m.group(1)) for l in links for m in [re.match(re.escape(fid) + r'-d(\d+)$', l)] if m]
    idx = sorted({i for i in ds if i < n})
    if not idx:
        idx = list(range(n))
    cs = ['%s-c%d' % (fid, i) for i in idx]
    out = []
    for l in links:
        for x in (cs if l == cid else [l]):
            if x not in out:
                out.append(x)
    return out

GROUPS = CFG['groups']
LABEL = {'fail': 'Fail', 'partial': 'Partly works', 'pass': 'Pass', 'blocked': 'Not tested', 'review': 'Needs review'}
COLOR = {'fail': '#c71a1e', 'partial': '#a45512', 'pass': '#127147', 'blocked': '#74767b', 'review': '#3f5fd3'}


REVIEW_SVG = ('<svg class="sic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="currentColor"/>'
              '<path d="M9.6 9.6a2.4 2.4 0 1 1 3.4 2.2c-.6.3-1 .8-1 1.5v.2" stroke="var(--hui-color-icon-white,#fff)" stroke-width="1.8" stroke-linecap="round" fill="none"/>'
              '<circle cx="12" cy="16.6" r="1.1" fill="var(--hui-color-icon-white,#fff)"/></svg>')


def svg_for(st):
    m = re.search(r'<span class="badge s-%s">(<svg.*?</svg>)' % st, REF, re.S)
    if m:
        return m.group(1)
    return REVIEW_SVG if st == 'review' else ''


CHECK_SVG = re.search(r'<span class="mbox">(<svg.*?</svg>)', REF, re.S).group(1)
e = lambda s: html.escape(str(s or ''), quote=True)

IMG = {}


def png_size(path):
    with open(path, 'rb') as f:
        head = f.read(24)
    if head[:8] == b'\x89PNG\r\n\x1a\n':
        return struct.unpack('>II', head[16:24])
    return (16, 10)


def resolve(group, p):
    if not p:
        return None
    # findings.json may hold absolute paths from another work dir; the copy in $QA/out wins.
    local = os.path.join(QA, 'out', group, os.path.basename(p))
    if os.path.exists(local):
        return local
    return p if os.path.isabs(p) and os.path.exists(p) else None


def add_media(group, p):
    path = resolve(group, p)
    if not path:
        return None, None
    key = '%s/%s' % (group, os.path.basename(path))
    if key not in IMG:
        dst = os.path.join(SITE, 'media', group, os.path.basename(path))
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        shutil.copyfile(path, dst)
        IMG[key] = 'media/' + key
    return key, path


def clean_label(s):
    # Marker numbers are not shown: "1 From master to" -> "From master to". A bare value like "8" stays.
    return re.sub(r'^\s*\d+(?:-\d+)?\s+(?=\S)', '', s or '')


def boxes_html(boxes, view_id, fid, kind_override=None):
    out = []
    seen = []
    # Desired images show the target state: every highlight on them is blue (fix).
    if view_id.endswith('-desired'):
        kind_override = 'fix'
    for b in boxes:
        k = kind_override or b.get('kind', 'bad')
        x, y, w, h = (float(b.get(n, 0)) for n in ('x', 'y', 'w', 'h'))
        label = clean_label(b.get('label'))
        typ = b.get('type', 'rect')
        sig = (typ, label, round(x), round(y), round(w), round(h))
        if sig in seen:
            continue
        seen.append(sig)
        lid = b['_lid']
        default = ['%s-c' % fid] if b.get('img', 'app') == 'app' else ['%s-d%d' % (fid, i) for i in range(N_DES.get(fid, 0))]
        links = remap_links(fid, LINKS.get(lid) or b.get('links') or default)
        LAYERS.append({'id': lid, 'view': view_id, 'type': typ, 'kind': k, 'x': x, 'y': y, 'w': w, 'h': h, 'label': label, 'links': links})
        if typ == 'text':
            # layers.js reads a free text layer from a lone tip; its x is the tip center minus 15%.
            out.append('<span class="tip %s" data-layer-tip="%s" data-links="%s" style="left:%.3f%%;top:%.3f%%">%s</span>' % (k, lid, ' '.join(links), x + 15, y, e(label)))
            continue
        out.append('<span class="box %s" data-layer="%s" data-links="%s" style="left:%.3f%%;top:%.3f%%;width:%.3f%%;height:%.3f%%"></span>' % (k, lid, ' '.join(links), x, y, w, h))
        if label:
            cx = x + w / 2
            if y + h < 80:
                out.append('<span class="tip %s down" data-layer-tip="%s" style="left:%.3f%%;top:calc(%.3f%% + 12px)">%s</span>' % (k, lid, cx, y + h, e(label)))
            else:
                out.append('<span class="tip %s up" data-layer-tip="%s" style="left:%.3f%%;bottom:calc(%.3f%% + 12px)">%s</span>' % (k, lid, cx, 100 - y, e(label)))
    return ''.join(out)


def view(group, img, boxes, view_id, fid):
    key, path = add_media(group, img)
    if not key:
        return ''
    w, h = png_size(path)
    return ('<div class="media" data-media><div class="pane" data-pane="full" data-on><div class="view full" data-view="%s" style="aspect-ratio:%.4f">'
            '<img data-k="%s" alt="" style="width:100.000%%;left:0.000%%;top:0.000%%">%s</div></div></div>') % (view_id, w / h, key, boxes_html(boxes, view_id, fid))


def video(group, vid):
    key, _ = add_media(group, vid)
    if not key:
        return ''
    return ('<div class="media" data-media><div class="pane" data-pane="full" data-on>'
            '<video data-k="%s" controls muted playsinline style="width:100%%;display:block;border-radius:8px"></video></div></div>') % key




def priority_of(f):
    p = f.get('priority')
    if p in ('P1', 'P2', 'P3', 'P4'):
        return p
    return 'P4' if f['status'] == 'pass' else 'P3'


def article(f):
    g, st = f['group'], f['status']
    boxes = f.get('boxes') or []
    for i, b in enumerate(boxes):
        b['_lid'] = '%s-b%d' % (f['id'], i)
    app_boxes = [b for b in boxes if b.get('img', 'app') == 'app']
    des_boxes = [b for b in boxes if b.get('img') in ('desired', 'proto')]
    has_video = bool(resolve(g, f.get('video')))
    steps = ''.join('<li>%s</li>' % e(s) for s in f.get('steps') or [])
    desired = f.get('desired') or []
    if isinstance(desired, str):
        desired = [desired]
    fid = f['id']
    N_DES[fid] = len(desired)
    CURS[fid] = cur_points(f, len(desired))
    specs = [d.get('spec') if isinstance(d, dict) else None for d in desired]
    desired = [d.get('text', '') if isinstance(d, dict) else d for d in desired]
    f['desired'] = desired
    spec_attr = lambda i: ' data-spec="%s"' % e(specs[i]) if specs[i] else ''
    des_list = '<ul class="qlist des-list">%s</ul>' % ''.join(
        '<li class="qi" id="%s-d%d" data-item="%s-d%d" data-kind="des"><label class="qcheck"><input type="checkbox" data-check="%s-d%d"><span class="qbox" aria-hidden="true"><svg width="8" height="7" viewBox="0 0 8 7" fill="none"><path d="M1 2.82255L3.40897 5L7 1" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg></span></label><span class="qtext"%s>%s</span></li>' % (fid, i, fid, i, fid, i, spec_attr(i), e(d)) for i, d in enumerate(desired))
    f['_items'] = [{'id': '%s-c%d' % (fid, i), 'kind': 'cur', 'text': t} for i, t in enumerate(CURS[fid])] + [{'id': '%s-d%d' % (fid, i), 'kind': 'des', 'text': d} for i, d in enumerate(desired)]

    cur_media = (video(g, f.get('video')) if has_video else '') + view(g, f.get('app_img'), app_boxes, fid + '-app', fid)
    des_img = f.get('desired_img') if resolve(g, f.get('desired_img')) else (f.get('proto_img') if st != 'pass' else None)
    des_media = view(g, des_img, des_boxes, fid + '-desired', fid) if des_img else ''

    pr = priority_of(f)
    head = ('<article class="row" data-st="%s" data-g="%s" data-v="%d" data-p="%s" data-p0="%s" id="%s" data-fid="%s"><div class="card"><header><h3>%s</h3>'
            '<div class="hr"><button type="button" class="qmore" data-more="%s" aria-label="Cancelled items" hidden>&#8943;</button><span class="cid">%s</span>'
            '<button type="button" class="qpri" data-pri="%s" aria-haspopup="menu" aria-label="Priority %s">%s</button><span class="badge s-%s">%s%s</span></div></header>'
            '<details class="fold"><summary>Why it matters</summary><p>%s</p></details>'
            '<details class="fold"><summary>Steps</summary><ol>%s</ol></details>') % (
        st, g, 1 if has_video else 0, pr, pr, e(f['id']), e(f['id']), e(f['title']), e(f['id']), e(f['id']), e(f['id']), pr, pr, st, svg_for(st), LABEL[st], e(f.get('why')), steps)

    cur_title = 'Why not tested' if st == 'blocked' else 'Current'
    cur_cls = 'cur neutral' if st in ('blocked', 'pass') else 'cur'
    cur_aside = '<aside><div class="%s"><h4>%s</h4><ul class="qlist cur-list">%s</ul></div>' % (cur_cls, cur_title, ''.join('<li class="qi" id="%s-c%d" data-item="%s-c%d" data-kind="cur">%s</li>' % (fid, i, fid, i, e(t)) for i, t in enumerate(CURS[fid])))

    if st == 'pass':
        f['_items'] = [i for i in f['_items'] if i['kind'] == 'cur']
        cur_list = '<ul class="qlist cur-list">%s</ul>' % ''.join('<li class="qi" id="%s-c%d" data-item="%s-c%d" data-kind="cur">%s</li>' % (fid, i, fid, i, e(t)) for i, t in enumerate(CURS[fid]))
        media = '<div class="passmedia">%s</div>' % cur_media if cur_media else ''
        return head + '<details class="fold passcur"><summary>Current</summary><div class="foldbody">%s%s</div></details></div></article>' % (cur_list, media)

    if not cur_media and not des_media:
        body = '<div class="body nomedia"><div class="left"></div>%s<div class="des"><h4>Desired</h4>%s</div></aside><div class="segrow"></div></div>' % (cur_aside, des_list)
    else:
        body = '<div class="body"><div class="left">%s</div>%s</aside>' % (cur_media, cur_aside)
        if st != 'pass':
            body += '<div class="left">%s</div><aside><div class="des"><h4>Desired</h4>%s</div></aside>' % (des_media, des_list)
        else:
            body = body[:-len('</aside>')] + '<div class="des"><h4>Desired</h4>%s</div></aside>' % des_list
        body += '<div class="segrow"></div></div>'
    return head + body + '</div></article>'


def main():
    findings = []
    for g in GROUPS:
        p = os.path.join(QA, 'out', g, 'findings.json')
        if os.path.exists(p):
            for f in json.load(open(p)):
                f.setdefault('group', g)
                f['status'] = STATUS_ALIAS.get(f['status'], f['status'])
                if f['status'] not in LABEL:
                    sys.exit('%s: bad status %r' % (f.get('id'), f['status']))
                findings.append(f)
    findings.sort(key=lambda f: (f['group'], f['id']))
    counts = {k: sum(1 for f in findings if f['status'] == k) for k in LABEL}

    title = CFG['title']
    pre = REF[:REF.find('<body')]
    pre = re.sub(r'<title>.*?</title>', '<title>%s</title>' % title, pre, flags=re.S)
    pre = pre.replace('</style>', '.vidtag{font-size:11px;color:#74767b}</style>', 1)

    bar = '<button type="button" data-st="all" aria-pressed="true">All</button>'
    for st in ('fail', 'partial', 'review', 'pass', 'blocked'):
        bar += '<button type="button" data-st="%s" aria-pressed="false" style="--sc:%s">%s%s %d</button>' % (st, COLOR[st], svg_for(st), LABEL[st], counts[st])
    bar += ('<button type="button" data-st="cancelled" aria-pressed="false" hidden>'
            '<svg class="sic" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="7" fill="currentColor"/>'
            '<path d="M5.5 5.5l5 5M10.5 5.5l-5 5" stroke="var(--hui-color-icon-white,#fff)" stroke-width="1.5" stroke-linecap="round"/></svg>Cancelled 0</button>')
    opts = ''.join('<button type="button" class="mopt" role="menuitemcheckbox" aria-checked="false" data-v="%s"><span class="mbox">%s</span>%s</button>' % (g, CHECK_SVG, e(n)) for g, n in GROUPS.items())
    bar += ('<div class="msel" id="areasel"><button type="button" class="mtrig" aria-haspopup="menu" aria-expanded="false" aria-label="Filter by area">'
            '<span class="mlab">All areas</span><span class="mchev"></span></button><div class="mmenu" role="menu" hidden>%s</div></div>'
            '<div class="pchips" id="prisel" role="group" aria-label="Filter by priority">%s</div>'
            '<span class="count" id="fcount"></span>') % (opts, ''.join(
                '<button type="button" class="qpri %s pfilt" aria-pressed="false" data-v="%s">%s</button>' % (p.lower(), p, p) for p in ('P1', 'P2', 'P3', 'P4')))
    sub = e(CFG.get('subtitle', ''))
    for k, s in (CFG.get('sources') or {}).items():
        a = '<a href="%s" target="_blank" rel="noopener">%s</a>' % (e(s['url']), e(s['label']))
        sub = sub.replace('{%s}' % k, a)
    header = ('<body><main>\n<header class="top"><div class="toprow"><h1>%s</h1><div class="qio" id="qio"></div></div>\n<p style="margin:4px 0 0;color:#74767b;font-size:13px">'
              '%s</p>'
              '<div class="filterbar" role="toolbar" aria-label="Filter cases">%s</div></header>\n') % (e(title), sub, bar)

    parts = []
    for g, name in GROUPS.items():
        rows = [f for f in findings if f['group'] == g]
        if not rows:
            continue
        parts.append('<h2 class="gh" data-gh="%s">%s</h2>' % (g, e(name)))
        parts.extend(article(f) for f in rows)

    tail_start = REF.find('</main><script>var IMG=')
    img_end = REF.find('};', tail_start) + 2
    js = REF[img_end:]
    js = js.replace('</script></body></html>', '</script>')
    for a, b in (("(!vid||r.dataset.v==='1')", "(!vid||r.dataset.v==='1')&&(!window.qaPriOk||window.qaPriOk(r))"),
                 ("if(vid)h.push('video=1');", "if(vid)h.push('video=1');if(window.qaPriHash&&window.qaPriHash())h.push(window.qaPriHash());"),
                 ("n+' of '+rows.length+' cases'", "n+'/'+rows.length"),
                 ('function tog(set,v){', 'window.qaApply=apply;function tog(set,v){')):
        assert a in js, a
        js = js.replace(a, b, 1)
    tail = '</main><script src="config.js"></script><script>var IMG=%s;\n' % json.dumps(IMG) + js
    tail += '<script src="state.js"></script><script src="layers.js"></script><script src="app.js"></script></body></html>'
    os.makedirs(SITE, exist_ok=True)
    open(OUT, 'w').write(pre + header + '\n'.join(parts) + '\n' + tail)
    pre_q = '<link rel="stylesheet" href="qa.css">'
    h = open(OUT).read().replace('</head>', pre_q + '</head>', 1)
    open(OUT, 'w').write(h)
    for name in ('state.js', 'app.js', 'layers.js', 'qa.css'):
        dst = os.path.join(SITE, name)
        shutil.copyfile(os.path.join(HERE, 'site-assets', name), dst)
    open(os.path.join(SITE, 'config.js'), 'w').write('window.QA_CONFIG = {stateUrl: "http://127.0.0.1:%d/api/state", localUrl: "http://127.0.0.1:%d/", report: %s};\n' % (PORT, PORT, json.dumps(REPORT_ID)))
    rep_json = {'report': REPORT_ID, 'title': title, 'built': datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds'), 'groups': GROUPS, 'findings': []}
    for f in findings:
        g = f['group']
        r = lambda p: ('media/' + '%s/%s' % (g, os.path.basename(resolve(g, p)))) if resolve(g, p) else None
        des_img = f.get('desired_img') if resolve(g, f.get('desired_img')) else (f.get('proto_img') if f['status'] != 'pass' else None)
        rep_json['findings'].append({'id': f['id'], 'group': g, 'title': f['title'], 'status': f['status'], 'priority': priority_of(f), 'why': f.get('why'), 'steps': f.get('steps') or [],
            'current': f.get('current'), 'desired': f.get('desired') if isinstance(f.get('desired'), list) else [f.get('desired')],
            'app_img': r(f.get('app_img')), 'desired_img': r(des_img) if des_img else None, 'video': r(f.get('video')),
            'items': f['_items'], 'layers': [l for l in LAYERS if l['id'].startswith(f['id'] + '-b')]})
    json.dump(rep_json, open(os.path.join(SITE, 'report.json'), 'w'), indent=1)
    print('wrote', OUT, len(findings), 'findings', counts, '%.2f MB' % (os.path.getsize(OUT) / 1e6), len(LAYERS), 'layers')


main()
