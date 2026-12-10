#!/usr/bin/env python3
"""Print findings that still need a retest for one copy."""
import argparse, glob, json, os, sys

HERE = os.getcwd()


def load_findings(site):
    rp = os.path.join(site, 'report.json')
    if os.path.exists(rp):
        with open(rp, encoding='utf-8') as f:
            rep = json.load(f)
        return rep.get('report'), rep['findings']
    out = []
    for p in sorted(glob.glob(os.path.join(HERE, 'out', '*', 'findings.json'))):
        with open(p, encoding='utf-8') as f:
            for x in json.load(f):
                items = [{'id': x['id'] + '-c0', 'kind': 'cur', 'text': x.get('current', '')}]
                items += [{'id': '%s-d%d' % (x['id'], i), 'kind': 'des', 'text': t}
                          for i, t in enumerate(x.get('desired', []))]
                out.append(dict(x, items=items))
    return None, out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--copy', default='owner')
    ap.add_argument('--report')
    ap.add_argument('--site', default=os.path.join(HERE, 'site'))
    ap.add_argument('--data', default=os.path.join(HERE, 'state-data'))
    ap.add_argument('--state', help='state json file instead of the server data file')
    a = ap.parse_args()

    rname, findings = load_findings(a.site)
    report = a.report or rname
    if not report:
        sys.exit('no report id: run build.py first or pass --report')
    path = a.state or os.path.join(a.data, report, a.copy + '.json')
    try:
        with open(path, encoding='utf-8') as f:
            state = json.load(f)
    except FileNotFoundError:
        state = {}
    items = state.get('items', {})

    res = []
    for fd in findings:
        status = (items.get(fd['id']) or {}).get('status') or fd.get('status')
        if status in ('pass', 'cancelled'):
            continue
        des = [i for i in fd['items'] if i['kind'] == 'des']
        cancelled = [i for i in fd['items'] if items.get(i['id'], {}).get('cancelled')]
        open_ = [i for i in des if not items.get(i['id'], {}).get('cancelled')
                 and not items.get(i['id'], {}).get('checked')]
        if not open_:
            continue
        pri = (items.get(fd['id']) or {}).get('priority') or fd.get('priority') or 'P4'
        res.append({'id': fd['id'], 'title': fd['title'], 'status': status, 'priority': pri,
                    'open': [{'id': i['id'], 'text': i['text']} for i in open_],
                    'cancelled': [{'id': i['id'], 'text': i['text']} for i in cancelled]})
    res.sort(key=lambda r: r['priority'])
    json.dump({'report': report, 'copy': a.copy, 'state_rev': state.get('rev', 0), 'findings': res},
              sys.stdout, ensure_ascii=False, indent=1)
    print()


if __name__ == '__main__':
    main()
