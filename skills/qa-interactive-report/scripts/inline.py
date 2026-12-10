#!/usr/bin/env python3
"""Build review/index.html (single file, no subresources) from site/ for the proto iframe."""
import base64, json, mimetypes, os, re, sys, tempfile

QA = os.getcwd()
SITE = os.path.join(QA, 'site')
OUT_DIR = os.path.join(QA, 'review')
mimetypes.add_type('video/mp4', '.mp4')


def rd(name):
    with open(os.path.join(SITE, name), encoding='utf-8') as f:
        return f.read()


def js_safe(text):
    return text.replace('</script', '<\\/script').replace('<!--', '<\\!--')


def data_uri(rel):
    path = os.path.join(SITE, rel)
    mt = mimetypes.guess_type(path)[0] or 'application/octet-stream'
    with open(path, 'rb') as f:
        return 'data:%s;base64,%s' % (mt, base64.b64encode(f.read()).decode('ascii'))


def main():
    copy = sys.argv[sys.argv.index('--copy') + 1] if '--copy' in sys.argv else 'owner'
    with open(os.path.join(SITE, 'report.json'), encoding='utf-8') as f:
        report = json.load(f)['report']
    OWNER = os.path.join(QA, 'state-data', report, copy + '.json')
    h = rd('index.html')
    h = h.replace('<link rel="stylesheet" href="qa.css">', '<style>' + rd('qa.css').replace('</style', '<\\/style') + '</style>', 1)

    m = re.search(r'var IMG=(\{.*?\});', h, re.S)
    img = json.loads(m.group(1))
    cache = {}
    new = {}
    for k, rel in img.items():
        cache[rel] = cache.get(rel) or data_uri(rel)
        new[k] = cache[rel]
    h = h[:m.start(1)] + json.dumps(new) + h[m.end(1):]
    h = re.sub(r'(<(?:img|video|source)\b[^>]*?\ssrc=")(media/[^"]+)(")', lambda mm: mm.group(1) + data_uri(mm.group(2)) + mm.group(3), h)

    try:
        with open(OWNER, encoding='utf-8') as f:
            baked = json.dumps(json.load(f), ensure_ascii=False)
    except (OSError, ValueError):
        baked = 'null'
    pre = '<script>window.QA_EMBED = true; window.QA_BAKED = %s;</script>' % js_safe(baked)

    def sub_script(name, first=False):
        nonlocal h
        tag = '<script src="%s"></script>' % name
        assert tag in h, name
        body = '<script>' + js_safe(rd(name)) + '</script>'
        if name == 'state.js':
            body = pre + body
        h = h.replace(tag, body, 1)

    for n in ('config.js', 'state.js', 'layers.js', 'app.js'):
        sub_script(n)

    os.makedirs(OUT_DIR, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=OUT_DIR, prefix='.index.', suffix='.tmp')
    with os.fdopen(fd, 'w', encoding='utf-8') as f:
        f.write(h)
    os.replace(tmp, os.path.join(OUT_DIR, 'index.html'))
    print('wrote review/index.html %.2f MB' % (len(h.encode('utf-8')) / 1e6))


if __name__ == '__main__':
    main()
