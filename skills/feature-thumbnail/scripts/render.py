#!/usr/bin/env python3
"""Compose a staging screenshot into a "feature thumbnail": tight crop on a soft
blue->mint gradient, rounded white card, purple cursor. Stdlib only (no PIL).

Example:
  render.py --shot staging.png --crop 148,15,2220,992 --cursor 500,194 \
            --patch 2597,59,303,77 --out thumb.png

All coordinates are SOURCE-image pixels (the screenshot's real pixel size).
"""
import argparse, base64, os, shutil, struct, subprocess, sys, tempfile

CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"


def png_size(path):
    with open(path, "rb") as f:
        head = f.read(24)
    if head[:8] != b"\x89PNG\r\n\x1a\n":
        out = subprocess.run(["sips", "-g", "pixelWidth", "-g", "pixelHeight", path],
                             capture_output=True, text=True).stdout.split()
        return int(out[out.index("pixelWidth:") + 1]), int(out[out.index("pixelHeight:") + 1])
    return struct.unpack(">II", head[16:24])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--shot", required=True, help="source screenshot (png/jpg)")
    ap.add_argument("--crop", help="x,y,w,h region of the screenshot to show (default: whole image)")
    ap.add_argument("--pad", default="0",
                    help="white breathing room added OUTSIDE the crop, in source px, CSS order: all | v,h | t,r,b,l. "
                         "Crop strictly inside the app content, then use --pad for the margin (never include frame/border pixels as padding)")
    ap.add_argument("--out", required=True)
    ap.add_argument("--canvas-width", type=int, default=2000)
    ap.add_argument("--canvas", help="WxH to force canvas size (card is centered)")
    ap.add_argument("--card-width", type=int, default=1600, help="card width in output px")
    ap.add_argument("--margin-y", type=int, default=200, help="vertical margin when canvas height is auto")
    ap.add_argument("--radius", type=int, default=26)
    ap.add_argument("--cursor", action="append", default=[],
                    help="x,y[,color[,label]] tip position; repeatable. color: purple|green|#hex")
    ap.add_argument("--patch", action="append", default=[],
                    help="sx,sy,sw,sh[,right] extra region (e.g. a CTA outside the crop) pasted at the card's "
                         "right edge, vertically aligned with where it sits in the source; right = gap in output px (default 36)")
    ap.add_argument("--cover", action="append", default=[],
                    help="x,y,w,h[,color[,radius]] paint over a region (hide sidebar items/PII, or grey skeleton bars)")
    ap.add_argument("--scale", type=float, default=1.0, help="device scale factor (2 = retina output)")
    ap.add_argument("--keep-html", action="store_true", help="write <out>.html next to the output for hand edits")
    a = ap.parse_args()

    sw, sh = png_size(a.shot)
    cx, cy, cw, ch = (map(float, a.crop.split(","))) if a.crop else (0, 0, sw, sh)
    pv = [float(v) for v in a.pad.split(",")]
    pt, pr, pb, pl = {1: pv * 4, 2: [pv[0], pv[1], pv[0], pv[1]], 4: pv}[len(pv)]
    ow, oh = cw, ch
    cx, cy, cw, ch = cx - pl, cy - pt, cw + pl + pr, ch + pt + pb
    s = a.card_width / cw
    card_h = round(ch * s)
    if a.canvas:
        W, H = map(int, a.canvas.lower().split("x"))
    else:
        W, H = a.canvas_width, card_h + 2 * a.margin_y
    card_l, card_t = round((W - a.card_width) / 2), round((H - card_h) / 2)

    mime = "image/png" if a.shot.lower().endswith("png") else "image/jpeg"
    with open(a.shot, "rb") as f:
        uri = f"data:{mime};base64," + base64.b64encode(f.read()).decode()

    def img(x, y, extra=""):
        return (f'<img src="{uri}" style="position:absolute;width:{sw * s:.2f}px;'
                f'left:{-x * s:.2f}px;top:{-y * s:.2f}px;{extra}">')

    parts = [img(cx, cy)]

    for x, y, w, h in ((0, 0, cw, pt), (0, pt + oh, cw, pb), (0, 0, pl, ch), (pl + ow, 0, pr, ch)):
        if w > 0 and h > 0:
            parts.append(f'<div style="position:absolute;left:{x * s:.2f}px;top:{y * s:.2f}px;'
                         f'width:{w * s:.2f}px;height:{h * s:.2f}px;background:#fff"></div>')

    for c in a.cover:
        p = c.split(",")
        x, y, w, h = map(float, p[:4])
        color = p[4] if len(p) > 4 else "#fff"
        rad = p[5] if len(p) > 5 else "0"
        parts.append(f'<div style="position:absolute;left:{(x - cx) * s:.2f}px;top:{(y - cy) * s:.2f}px;'
                     f'width:{w * s:.2f}px;height:{h * s:.2f}px;background:{color};border-radius:{rad}px"></div>')

    for pt in a.patch:
        p = pt.split(",")
        px, py, pw, ph = map(float, p[:4])
        right = float(p[4]) if len(p) > 4 else 36
        left = a.card_width - right - pw * s
        parts.append(f'<div style="position:absolute;left:{left:.2f}px;top:{(py - cy) * s:.2f}px;'
                     f'width:{pw * s:.2f}px;height:{ph * s:.2f}px;overflow:hidden;background:#fff">'
                     + img(px, py) + '</div>')

    colors = {"purple": "#9250E5", "green": "#2CB67F"}
    for cur in a.cursor:
        p = cur.split(",", 3)
        x, y = float(p[0]), float(p[1])
        col = colors.get(p[2], p[2]) if len(p) > 2 and p[2] else colors["purple"]
        label = p[3] if len(p) > 3 else ""
        tx, ty = (x - cx) * s, (y - cy) * s
        parts.append(
            f'<svg style="position:absolute;left:{tx - 6:.1f}px;top:{ty - 6:.1f}px;width:64px;height:64px;'
            f'filter:drop-shadow(0 4px 6px rgba(60,30,110,.35))" viewBox="0 0 64 64">'
            f'<path d="M6 6 L58 24 L34 34 L24 58 Z" fill="{col}" stroke="#fff" stroke-width="5" '
            f'stroke-linejoin="round" paint-order="stroke"/></svg>')
        if label:
            parts.append(
                f'<div style="position:absolute;right:{a.card_width - tx + 30:.1f}px;top:{ty + 22:.1f}px;'
                f'background:{col};color:#fff;font:600 34px/1 Inter,-apple-system,Helvetica,sans-serif;'
                f'padding:14px 20px;border-radius:8px;box-shadow:0 3px 10px rgba(60,30,110,.3);'
                f'outline:3px solid #fff">{label}</div>')

    html = f"""<!doctype html><html><head><meta charset="utf-8"><style>
*{{margin:0;box-sizing:border-box}}
body{{width:{W}px;height:{H}px;overflow:hidden;position:relative;
 background:
  radial-gradient(900px 700px at 0% 0%, #e6f1fe 0%, rgba(230,241,254,0) 70%),
  radial-gradient(1000px 650px at 38% 18%, #d9eafb 0%, rgba(217,234,251,0) 70%),
  radial-gradient(1100px 700px at 92% 8%, #c9ecdc 0%, rgba(201,236,220,0) 70%),
  radial-gradient(900px 700px at 100% 100%, #effaf5 0%, rgba(239,250,245,0) 70%),
  linear-gradient(135deg,#e3effc 0%,#dcecf8 45%,#e4f4ee 100%)}}
.card{{position:absolute;left:{card_l}px;top:{card_t}px;width:{a.card_width}px;height:{card_h}px;background:#fff;
 border-radius:{a.radius}px;overflow:hidden;
 box-shadow:0 2px 6px rgba(30,60,100,.08),0 18px 50px rgba(30,70,110,.16)}}
.card-wrap{{position:absolute;inset:0}}
</style></head><body><div class="card">{''.join(parts)}</div></body></html>"""

    out = os.path.abspath(a.out)
    work = tempfile.mkdtemp(prefix="thumb-")
    html_path = os.path.join(work, "thumb.html")
    with open(html_path, "w") as f:
        f.write(html)
    if a.keep_html:
        shutil.copy(html_path, out + ".html")
    cmd = [CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars",
           f"--user-data-dir={os.path.join(work, 'profile')}", f"--window-size={W},{H}",
           f"--force-device-scale-factor={a.scale}", f"--screenshot={out}", "file://" + html_path]
    r = subprocess.run(cmd, capture_output=True, text=True)
    shutil.rmtree(work, ignore_errors=True)
    if not os.path.exists(out):
        sys.exit("Chrome did not write the screenshot (sandbox? run outside the sandbox):\n" + r.stderr[-800:])
    print(out, f"{W}x{H}", f"scale={s:.3f}")


if __name__ == "__main__":
    main()
