#!/usr/bin/env python3
"""QA report server: static site (with Range) + state API. Stdlib only."""
import argparse, json, mimetypes, os, re, subprocess, sys, threading, time
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs, unquote

NAME_RE = re.compile(r'^[a-z0-9-]{1,40}$')
ORIGIN_RE = re.compile(r'^(null|http://(127\.0\.0\.1|localhost)(:\d+)?)$')
MAX_BODY = 5 * 1024 * 1024
LOCK = threading.Lock()
mimetypes.add_type('video/mp4', '.mp4')
mimetypes.add_type('text/javascript', '.js')
mimetypes.add_type('application/json', '.json')

SITE = DATA = None
INLINE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'inline.py')
INLINE_STATE = {'timer': None, 'running': False, 'again': False}
INLINE_LOCK = threading.Lock()


def run_inline():
    with INLINE_LOCK:
        if INLINE_STATE['running']:
            INLINE_STATE['again'] = True
            return
        INLINE_STATE['running'] = True
    try:
        while True:
            try:
                subprocess.run([sys.executable, '-I', INLINE], timeout=120, capture_output=True)
            except Exception:
                pass
            with INLINE_LOCK:
                if not INLINE_STATE['again']:
                    INLINE_STATE['running'] = False
                    return
                INLINE_STATE['again'] = False
    except BaseException:
        with INLINE_LOCK:
            INLINE_STATE['running'] = False
        raise


def schedule_inline(delay=2.0):
    if not os.path.exists(INLINE):
        return
    with INLINE_LOCK:
        if INLINE_STATE['timer']:
            INLINE_STATE['timer'].cancel()
        t = threading.Timer(delay, run_inline)
        t.daemon = True
        INLINE_STATE['timer'] = t
        t.start()


def now():
    return datetime.now(timezone.utc).isoformat(timespec='seconds')


def state_path(report, copy):
    return os.path.join(DATA, report, copy + '.json')


def read_state(report, copy):
    try:
        with open(state_path(report, copy), encoding='utf-8') as f:
            return json.load(f)
    except FileNotFoundError:
        return {'report': report, 'copy': copy, 'rev': 0, 'updated': None, 'items': {}, 'layers': {}}


def write_state(report, copy, state):
    path = state_path(report, copy)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = '%s.%d.tmp' % (path, threading.get_ident())
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(state, f, ensure_ascii=False, indent=1)
        f.flush()
        os.fsync(f.fileno())
    os.replace(tmp, path)


class Handler(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    server_version = 'QAServer/1'

    def log_message(self, fmt, *args):
        if os.environ.get('QA_SERVER_QUIET') != '1':
            super().log_message(fmt, *args)

    # ---- helpers
    def cors(self):
        origin = self.headers.get('Origin')
        if origin and ORIGIN_RE.match(origin):
            self.send_header('Access-Control-Allow-Origin', origin)
            self.send_header('Vary', 'Origin')

    def send_json(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode('utf-8')
        self.send_response(code)
        self.cors()
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        if self.command != 'HEAD':
            self.wfile.write(body)

    def read_body(self):
        n = int(self.headers.get('Content-Length') or 0)
        if n > MAX_BODY:
            return None
        return self.rfile.read(n) if n else b''

    def api_parts(self):
        u = urlparse(self.path)
        parts = [unquote(p) for p in u.path.split('/') if p]
        return u, parts

    # ---- verbs
    def do_OPTIONS(self):
        self.send_response(204)
        self.cors()
        self.send_header('Access-Control-Allow-Methods', 'GET, HEAD, PUT, POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type, If-Match')
        self.send_header('Access-Control-Allow-Private-Network', 'true')
        self.send_header('Access-Control-Max-Age', '600')
        self.send_header('Content-Length', '0')
        self.end_headers()

    def do_HEAD(self):
        self.do_GET()

    def do_GET(self):
        u, parts = self.api_parts()
        if parts[:2] == ['api', 'state']:
            return self.api_get(parts[2:])
        return self.static(u.path)

    def do_PUT(self):
        u, parts = self.api_parts()
        if parts[:2] != ['api', 'state'] or len(parts) != 4:
            return self.send_json(404, {'error': 'not found'})
        report, copy = parts[2], parts[3]
        if not (NAME_RE.match(report) and NAME_RE.match(copy)):
            return self.send_json(400, {'error': 'bad name'})
        raw = self.read_body()
        if raw is None:
            return self.send_json(413, {'error': 'too large'})
        try:
            body = json.loads(raw.decode('utf-8'))
            if not isinstance(body, dict) or not isinstance(body.get('items', {}), dict) \
                    or not isinstance(body.get('layers', {}), dict):
                raise ValueError
        except ValueError:
            return self.send_json(400, {'error': 'bad json'})
        im = self.headers.get('If-Match')
        with LOCK:
            cur = read_state(report, copy)
            if im is not None:
                try:
                    ok = int(im.strip('" ')) == cur['rev']
                except ValueError:
                    ok = False
                if not ok:
                    return self.send_json(409, {'error': 'rev mismatch', 'rev': cur['rev']})
            new = {'report': report, 'copy': copy, 'rev': cur['rev'] + 1, 'updated': now(),
                   'items': body.get('items', {}), 'layers': body.get('layers', {})}
            write_state(report, copy, new)
        if copy == 'owner':
            schedule_inline()
        self.send_json(200, {'rev': new['rev']})

    def do_POST(self):
        u, parts = self.api_parts()
        if not (parts[:2] == ['api', 'state'] and len(parts) == 5 and parts[4] == 'duplicate'):
            return self.send_json(404, {'error': 'not found'})
        report, copy = parts[2], parts[3]
        to = (parse_qs(u.query).get('to') or [''])[0]
        if not (NAME_RE.match(report) and NAME_RE.match(copy) and NAME_RE.match(to)):
            return self.send_json(400, {'error': 'bad name'})
        self.read_body()
        with LOCK:
            if not os.path.exists(state_path(report, copy)):
                return self.send_json(404, {'error': 'source copy has no state'})
            src = read_state(report, copy)
            dst = read_state(report, to)
            new = dict(src, copy=to, rev=dst['rev'] + 1, updated=now())
            write_state(report, to, new)
        self.send_json(200, {'copy': to, 'rev': new['rev']})

    def api_get(self, rest):
        if len(rest) == 1:
            report = rest[0]
            if not NAME_RE.match(report):
                return self.send_json(400, {'error': 'bad name'})
            d = os.path.join(DATA, report)
            names = sorted(f[:-5] for f in os.listdir(d) if f.endswith('.json')) if os.path.isdir(d) else []
            return self.send_json(200, {'report': report, 'copies': names})
        if len(rest) == 2:
            report, copy = rest
            if not (NAME_RE.match(report) and NAME_RE.match(copy)):
                return self.send_json(400, {'error': 'bad name'})
            return self.send_json(200, read_state(report, copy))
        self.send_json(404, {'error': 'not found'})

    # ---- static
    def static(self, url_path):
        rel = unquote(url_path).lstrip('/')
        if '\x00' in rel:
            return self.send_error(400)
        if rel == '' or rel.endswith('/'):
            rel += 'index.html'
        full = os.path.realpath(os.path.join(SITE, rel))
        if full != SITE and not full.startswith(SITE + os.sep):
            return self.send_error(403)
        if not os.path.isfile(full):
            return self.send_error(404)
        size = os.path.getsize(full)
        ctype = mimetypes.guess_type(full)[0] or 'application/octet-stream'
        if ctype.startswith('text/') or ctype in ('application/json',):
            ctype += '; charset=utf-8'
        start, end, code = 0, size - 1, 200
        rng = self.headers.get('Range')
        if rng:
            m = re.match(r'^bytes=(\d*)-(\d*)$', rng.strip())
            if m and (m.group(1) or m.group(2)):
                if m.group(1):
                    start = int(m.group(1))
                    end = int(m.group(2)) if m.group(2) else size - 1
                else:
                    start = max(0, size - int(m.group(2)))
                end = min(end, size - 1)
                if start >= size or start > end:
                    self.send_response(416)
                    self.send_header('Content-Range', 'bytes */%d' % size)
                    self.send_header('Content-Length', '0')
                    self.end_headers()
                    return
                code = 206
        length = end - start + 1
        self.send_response(code)
        self.cors()
        self.send_header('Content-Type', ctype)
        self.send_header('Accept-Ranges', 'bytes')
        self.send_header('Cache-Control', 'no-cache')
        if code == 206:
            self.send_header('Content-Range', 'bytes %d-%d/%d' % (start, end, size))
        self.send_header('Content-Length', str(length))
        self.end_headers()
        if self.command == 'HEAD':
            return
        try:
            with open(full, 'rb') as f:
                f.seek(start)
                left = length
                while left > 0:
                    chunk = f.read(min(65536, left))
                    if not chunk:
                        break
                    self.wfile.write(chunk)
                    left -= len(chunk)
        except (BrokenPipeError, ConnectionResetError):
            pass


def main():
    global SITE, DATA
    ap = argparse.ArgumentParser()
    ap.add_argument('--port', type=int, default=4322)
    ap.add_argument('--site', default='site')
    ap.add_argument('--data', default='state-data')
    ap.add_argument('--host', default='127.0.0.1')
    a = ap.parse_args()
    SITE = os.path.realpath(a.site)
    DATA = os.path.realpath(a.data)
    os.makedirs(SITE, exist_ok=True)
    os.makedirs(DATA, exist_ok=True)
    schedule_inline(0.1)
    srv = ThreadingHTTPServer((a.host, a.port), Handler)
    srv.daemon_threads = True
    print('QA server on http://%s:%d  site=%s data=%s' % (a.host, a.port, SITE, DATA), flush=True)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == '__main__':
    main()
