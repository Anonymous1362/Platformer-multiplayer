"""Trimmed sprite atlases (spec §9.5 and §9.7): every frame is cut to its visible pixels, packed with MaxRects
(best short side fit) into as few pages as fit, and described by a frame table the game reads: where the frame
sits on its page, where that cut sits in the full frame, and the anchor (the pivot the engine places on the
game position). Deterministic: the same frames give the same pages, byte for byte.

Frames come at 2x density on even-sized canvases with even anchors; the 1x set is the exact 2:1 box reduction
of each canvas (premultiplied, so edges do not darken), trimmed and packed on its own.
"""

import hashlib
import json
import os
import subprocess

from PIL import Image

ALPHA_MIN = 2  # alpha (0..255) a pixel needs to count as visible when trimming


def trim_box(im, pad, align=1):
    """The visible box of `im` grown by `pad`, its edges on multiples of `align`, clamped to the canvas."""
    alpha = im.getchannel('A').point(lambda a: 255 if a >= ALPHA_MIN else 0)
    box = alpha.getbbox()
    if box is None:
        return (0, 0, align, align)
    x0, y0, x1, y1 = box
    x0, y0 = max(0, x0 - pad), max(0, y0 - pad)
    x1, y1 = min(im.width, x1 + pad), min(im.height, y1 + pad)
    x0, y0 = x0 // align * align, y0 // align * align
    x1, y1 = -(-x1 // align) * align, -(-y1 // align) * align
    return (x0, y0, min(x1, im.width), min(y1, im.height))


def half(im):
    """Exact 2:1 reduction (box filter on premultiplied alpha)."""
    pm = im.convert('RGBa')
    return pm.resize((im.width // 2, im.height // 2), Image.BOX).convert('RGBA')


class MaxRects:
    def __init__(self, w, h):
        self.w, self.h = w, h
        self.free = [(0, 0, w, h)]

    def insert(self, rw, rh):
        best = None
        for fx, fy, fw, fh in self.free:
            if rw <= fw and rh <= fh:
                short, long_ = min(fw - rw, fh - rh), max(fw - rw, fh - rh)
                score = (short, long_, fy, fx)
                if best is None or score < best[0]:
                    best = (score, fx, fy)
        if best is None:
            return None
        _, x, y = best
        self._split(x, y, rw, rh)
        return x, y

    def _split(self, x, y, w, h):
        out = []
        for fx, fy, fw, fh in self.free:
            if x >= fx + fw or x + w <= fx or y >= fy + fh or y + h <= fy:
                out.append((fx, fy, fw, fh))
                continue
            if x > fx:
                out.append((fx, fy, x - fx, fh))
            if x + w < fx + fw:
                out.append((x + w, fy, fx + fw - x - w, fh))
            if y > fy:
                out.append((fx, fy, fw, y - fy))
            if y + h < fy + fh:
                out.append((fx, y + h, fw, fy + fh - y - h))
        self.free = [r for r in out if not any(r != o and _contains(o, r) for o in out)]
        self.free = list(dict.fromkeys(self.free))


def _contains(a, b):
    return a[0] <= b[0] and a[1] <= b[1] and a[0] + a[2] >= b[0] + b[2] and a[1] + a[3] >= b[1] + b[3]


SIZES = [(256, 256), (512, 256), (512, 512), (1024, 512), (1024, 1024), (2048, 1024), (2048, 2048)]


def pack(sizes, pad, max_side=2048):
    """Places rectangles (w, h) + padding on pages: the smallest single page that holds them all, else several
    pages of `max_side`. Returns (page sizes, [(page, x, y)])."""
    order = sorted(range(len(sizes)), key=lambda i: (-max(sizes[i]), -sizes[i][0] * sizes[i][1], i))
    for pw, ph in [s for s in SIZES if max(s) <= max_side]:
        bin_ = MaxRects(pw, ph)
        spots = {}
        for i in order:
            spot = bin_.insert(sizes[i][0] + pad, sizes[i][1] + pad)
            if spot is None:
                break
            spots[i] = (0, spot[0], spot[1])
        else:
            return [(pw, ph)], [spots[i] for i in range(len(sizes))]
    pages, bins, spots = [], [], {}
    for i in order:
        for p, b in enumerate(bins):
            spot = b.insert(sizes[i][0] + pad, sizes[i][1] + pad)
            if spot is not None:
                spots[i] = (p, spot[0], spot[1])
                break
        else:
            bins.append(MaxRects(max_side, max_side))
            pages.append((max_side, max_side))
            spot = bins[-1].insert(sizes[i][0] + pad, sizes[i][1] + pad)
            if spot is None:
                raise ValueError(f'frame {sizes[i]} does not fit a {max_side} page')
            spots[i] = (len(bins) - 1, spot[0], spot[1])
    return pages, [spots[i] for i in range(len(sizes))]


def build(frames, pad=2, align=1, max_side=2048):
    """`frames`: [(name, RGBA canvas, (anchor x, anchor y))]. Returns (page images, frame table dict)."""
    cuts = []
    for name, im, anchor in frames:
        box = trim_box(im, 1, align)
        cuts.append((name, im.crop(box), box, im.size, anchor))
    page_sizes, spots = pack([c[1].size for c in cuts], pad, max_side)
    pages = [Image.new('RGBA', s, (0, 0, 0, 0)) for s in page_sizes]
    table = {}
    for (name, cut, box, size, anchor), (p, x, y) in zip(cuts, spots):
        pages[p].paste(cut, (x + pad // 2, y + pad // 2))
        table[name] = {'page': p, 'x': x + pad // 2, 'y': y + pad // 2, 'w': cut.width, 'h': cut.height,
                       'trimX': box[0], 'trimY': box[1], 'srcW': size[0], 'srcH': size[1],
                       'anchorX': anchor[0], 'anchorY': anchor[1]}
    return pages, table


FRAME_FIELDS = ('page', 'x', 'y', 'w', 'h', 'trimX', 'trimY', 'srcW', 'srcH', 'anchorX', 'anchorY')


def rows(table):
    """The frame table as compact rows in FRAME_FIELDS order (what the game reads)."""
    return {name: [f[k] for k in FRAME_FIELDS] for name, f in sorted(table.items())}


def stats(pages, table):
    used = sum(f['w'] * f['h'] for f in table.values())
    area = sum(p.width * p.height for p in pages)
    return {'pages': [list(p.size) for p in pages], 'frames': len(table), 'usedPx': used, 'pagePx': area,
            'fill': round(used / area, 3), 'rgba8Bytes': area * 4,
            'meanFramePx': round(used / max(1, len(table)))}


def digest(path):
    with open(path, 'rb') as f:
        return hashlib.sha256(f.read()).hexdigest()


def write_json(path, data):
    """Writes JSON, then formats it with the repo's Prettier so `npm run verify` accepts it as is."""
    with open(path, 'w') as f:
        json.dump(data, f, indent=2)
        f.write('\n')
    root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
    subprocess.run(['npx', 'prettier', '--log-level', 'warn', '--write', path], cwd=root, check=True)
