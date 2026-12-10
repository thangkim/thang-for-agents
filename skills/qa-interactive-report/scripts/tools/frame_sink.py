#!/usr/bin/env python3
"""Save frames and images that a page POSTs, and serve compose.html. Stdlib only.

python3 -I frame_sink.py --root "$QA/out" --port 8823
POST /save  body {"name": "D/frames/D02/000123.jpg", "data": "data:image/jpeg;base64,..."}
GET  /tools/compose.html  canvas helper that draws marks and captions on an image, then saves it
GET  /<path>  files under --root (so compose.html can load screenshots)
"""
import argparse, base64, http.server, json, os

TOOLS = os.path.dirname(os.path.abspath(__file__))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--root', required=True)
    ap.add_argument('--port', type=int, default=8823)
    a = ap.parse_args()
    root = os.path.realpath(a.root)

    class H(http.server.SimpleHTTPRequestHandler):
        def translate_path(self, path):
            p = path.split('?')[0]
            if p.startswith('/tools/'):
                return os.path.join(TOOLS, os.path.basename(p))
            return os.path.join(root, os.path.normpath(p.lstrip('/')))

        def end_headers(self):
            self.send_header('Access-Control-Allow-Origin', '*')
            self.send_header('Access-Control-Allow-Headers', '*')
            super().end_headers()

        def do_OPTIONS(self):
            self.send_response(204)
            self.end_headers()

        def do_POST(self):
            d = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
            out = os.path.realpath(os.path.join(root, d['name']))
            if not out.startswith(root + os.sep):
                self.send_response(400)
                self.end_headers()
                return
            os.makedirs(os.path.dirname(out), exist_ok=True)
            with open(out, 'wb') as f:
                f.write(base64.b64decode(d['data'].split(',', 1)[1]))
            self.send_response(200)
            self.end_headers()
            self.wfile.write(b'ok')

        def log_message(self, *args):
            pass

    print('frame sink on http://127.0.0.1:%d root=%s' % (a.port, root), flush=True)
    http.server.ThreadingHTTPServer(('127.0.0.1', a.port), H).serve_forever()


if __name__ == '__main__':
    main()
