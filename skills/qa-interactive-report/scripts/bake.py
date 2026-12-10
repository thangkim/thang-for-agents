#!/usr/bin/env python3
"""Bake a server copy into site/state/<to>.json so a deployed site starts from it."""
import argparse, json, os, re, sys

HERE = os.getcwd()
NAME_RE = re.compile(r'^[a-z0-9-]{1,40}$')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--from', dest='src', required=True)
    ap.add_argument('--to', required=True)
    ap.add_argument('--report')
    ap.add_argument('--site', default=os.path.join(HERE, 'site'))
    ap.add_argument('--data', default=os.path.join(HERE, 'state-data'))
    a = ap.parse_args()
    if not (NAME_RE.match(a.src) and NAME_RE.match(a.to)):
        sys.exit('bad copy name')
    report = a.report
    if not report:
        try:
            with open(os.path.join(a.site, 'report.json'), encoding='utf-8') as f:
                report = json.load(f).get('report')
        except FileNotFoundError:
            pass
    if not report:
        sys.exit('no report id: run build.py first or pass --report')
    src = os.path.join(a.data, report, a.src + '.json')
    if not os.path.exists(src):
        sys.exit('no state at %s' % src)
    with open(src, encoding='utf-8') as f:
        st = json.load(f)
    st.update(copy=a.to, rev=0)
    os.makedirs(os.path.join(a.site, 'state'), exist_ok=True)
    dst = os.path.join(a.site, 'state', a.to + '.json')
    tmp = dst + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(st, f, ensure_ascii=False, indent=1)
    os.replace(tmp, dst)
    items, layers = st.get('items', {}), st.get('layers', {})
    print('baked %s/%s (rev %s) -> %s' % (report, a.src, 'source', dst))
    print('  items: %d checked, %d cancelled; layers: %d edited, %d added, %d deleted' % (
        sum(1 for v in items.values() if v.get('checked')),
        sum(1 for v in items.values() if v.get('cancelled')),
        sum(1 for v in layers.values() if not v.get('added') and not v.get('deleted')),
        sum(1 for v in layers.values() if v.get('added')),
        sum(1 for v in layers.values() if v.get('deleted'))))


if __name__ == '__main__':
    main()
