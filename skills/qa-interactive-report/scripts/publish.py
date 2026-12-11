#!/usr/bin/env python3
"""Make publish/ from site/: a static copy for proto deploy that needs no local server.

The deployed page cannot reach the local state server, so this copy has no stateUrl.
It starts from the state of one local copy (baked), and each viewer's edits stay in
their own browser. Each run gets a new publishId, so viewers start again from the
new baked state after a re-deploy.
"""
import argparse, datetime, json, os, re, shutil, sys

QA = os.getcwd()
NAME_RE = re.compile(r'^[a-z0-9-]{1,40}$')


def js_safe(text):
    return text.replace('</script', '<\\/script').replace('<!--', '<\\!--')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--from', dest='src', default='owner', help='local state copy to bake (default owner)')
    ap.add_argument('--copies', default='owner', help='comma list of copy names that start from that state')
    ap.add_argument('--site', default=os.path.join(QA, 'site'))
    ap.add_argument('--data', default=os.path.join(QA, 'state-data'))
    ap.add_argument('--out', default=os.path.join(QA, 'publish'))
    a = ap.parse_args()
    copies = [c.strip() for c in a.copies.split(',') if c.strip()]
    if not NAME_RE.match(a.src) or not copies or not all(NAME_RE.match(c) for c in copies):
        sys.exit('bad copy name: use lowercase a-z, 0-9 and "-"')
    try:
        with open(os.path.join(a.site, 'report.json'), encoding='utf-8') as f:
            report = json.load(f)['report']
    except (OSError, ValueError, KeyError):
        sys.exit('no site/report.json: run build.py first')

    src = os.path.join(a.data, report, a.src + '.json')
    if os.path.exists(src):
        with open(src, encoding='utf-8') as f:
            st = json.load(f)
    else:
        print('warn: no saved state at %s, the published report starts empty' % src, file=sys.stderr)
        st = {'items': {}, 'layers': {}}

    out = os.path.abspath(a.out)
    if out == os.path.abspath(a.site) or out == QA:
        sys.exit('--out must be a separate folder')
    if os.path.exists(out):
        shutil.rmtree(out)
    shutil.copytree(a.site, out, ignore=shutil.ignore_patterns('state', '.proto', '*.tmp'))

    publish_id = datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%d%H%M%S')
    with open(os.path.join(out, 'config.js'), 'w', encoding='utf-8') as f:
        f.write('window.QA_CONFIG = {stateUrl: "", published: true, publishId: %s, report: %s};\n'
                % (json.dumps(publish_id), json.dumps(report)))

    os.makedirs(os.path.join(out, 'state'))
    for c in copies:
        with open(os.path.join(out, 'state', c + '.json'), 'w', encoding='utf-8') as f:
            json.dump(dict(st, report=report, copy=c, rev=0), f, ensure_ascii=False, indent=1)

    # A sandboxed frame (the proto hub) runs the page in embed mode, which reads only
    # window.QA_BAKED, so put the owner start state inline as well.
    idx = os.path.join(out, 'index.html')
    with open(idx, encoding='utf-8') as f:
        h = f.read()
    tag = '<script src="state.js"></script>'
    if tag not in h:
        sys.exit('index.html has no state.js tag: rebuild with build.py')
    baked = json.dumps(dict(st, report=report, copy=copies[0], rev=0), ensure_ascii=False)
    h = h.replace(tag, '<script>window.QA_BAKED = %s;</script>' % js_safe(baked) + tag, 1)
    with open(idx, 'w', encoding='utf-8') as f:
        f.write(h)

    size = sum(os.path.getsize(os.path.join(d, n)) for d, _, ns in os.walk(out) for n in ns)
    items, layers = st.get('items', {}), st.get('layers', {})
    print('wrote %s (%.1f MB), publishId %s' % (out, size / 1e6, publish_id))
    print('  baked %s/%s into copies: %s' % (report, a.src, ', '.join(copies)))
    print('  items: %d checked, %d cancelled; layers: %d changed' % (
        sum(1 for v in items.values() if v.get('checked')),
        sum(1 for v in items.values() if v.get('cancelled')), len(layers)))


if __name__ == '__main__':
    main()
