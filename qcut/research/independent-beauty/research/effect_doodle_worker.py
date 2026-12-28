"""Doodle layout from the shared portrait matte. No model inference or script evaluation."""
import hashlib
import json
from math import floor
from pathlib import Path
import sys

import cv2
import numpy as np

from effect_face_worker import serve, validate_size

TABLE = 'effect-doodle-layout-v1.json'
DIGEST = '8da88f9d8b98fae8825a029bd604f1f2c75e20d60e7ac3a5365c49442b6aeb62'
MAX_STICKERS = 32
MAX_POINTS = 4096


def load_table(root):
    file = Path(root) / TABLE
    if file.is_symlink() or not file.is_file() or file.stat().st_size != 20709:
        raise ValueError('invalid doodle layout')
    data = file.read_bytes()
    if hashlib.sha256(data).hexdigest() != DIGEST:
        raise ValueError('incorrect doodle layout')
    return json.loads(data)


def nearest(x):
    return floor(x + 0.5)


def clean_matte(mask):
    filled = cv2.morphologyEx((mask > 0).astype('uint8') * 255, cv2.MORPH_CLOSE,
                             np.ones((5, 5), np.uint8), iterations=2)
    return cv2.morphologyEx(filled, cv2.MORPH_OPEN,
                            cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)), iterations=2)


def components(mask, connectivity, minimum):
    _, labels, stats, _ = cv2.connectedComponentsWithStats(mask, connectivity=connectivity)
    kept = np.flatnonzero(stats[1:, cv2.CC_STAT_AREA] >= minimum) + 1
    return labels, kept


def edges(mask, distance):
    expanded = cv2.dilate(mask, np.ones((distance, distance), np.uint8))
    smooth = cv2.pyrUp(expanded)
    for _ in range(6):
        smooth = cv2.medianBlur(smooth, 3)
    smooth = cv2.pyrDown(smooth)
    contours, _ = cv2.findContours(smooth, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    points = max(contours, key=len).reshape(-1, 2)[:-1] if contours else []
    return points, smooth


def free_rectangle(mask, wide=False):
    h, w = mask.shape
    rows = max(1, nearest(20*h/w))
    cells = cv2.resize(mask, (20, rows)) == 255
    heights = [0] * 21
    area, rect = 0, None
    # The tie-breaker is the first maximum encountered by the histogram scan.
    for y, row in enumerate(cells):
        stack = [-1]
        for x in range(21):
            heights[x] = heights[x]+1 if x < 20 and row[x] else 0
            while stack[-1] >= 0 and heights[stack[-1]] >= heights[x]:
                depth = heights[stack.pop()]
                left = stack[-1]+1
                if (x-left)*depth > area and (not wide or x-left >= depth):
                    area = (x-left)*depth
                    rect = (nearest(left*w/20), nearest((y+1-depth)*h/rows),
                            nearest(x*w/20), nearest((y+1)*h/rows))
            stack.append(x)
    return rect


def crop(cx, cy, width, height, w, h):
    rx, ry = nearest(width/2), nearest(height/2)
    x0, x1 = max(0, cx-rx), min(w, cx+rx)
    y0, y1 = max(0, cy-ry), min(h, cy+ry)
    return nearest((x0+x1)/2), nearest((y0+y1)/2), x1-x0, y1-y0


def group_index(ratio):
    if ratio < 0.3:
        return 4
    if 2 < ratio < 4:
        return 2
    return 3 if ratio > 4 else 1


def center(c, span, size, limit, offset):
    if size >= span-2:
        return c
    low = max(nearest(c-(span-size)/2), nearest(size/2))
    high = min(nearest(c+(span-size)/2), nearest(limit-size/2-1))
    return low + offset * (high-low)


def arrange(empty, table, seed):
    h, w = empty.shape
    entries = []

    def choose(options):
        return options[(seed+len(entries)) % len(options)]

    def place(box, group, turn, scale):
        gx, gy, gw, gh = box
        collection = table['groups'][group]
        ident, sh, sw = collection['stickers'][choose(collection['order'])]
        matrix = cv2.getRotationMatrix2D((sw//2, sh//2), choose(table['turns'][turn]), 1)
        co, si = abs(matrix[0, 0]), abs(matrix[0, 1])
        a, b = nearest(sw*co+sh*si), nearest(sh*co+sw*si)
        tw, th = nearest(gw*scale), nearest(gh*scale)
        if th/b < tw/a:
            tw = floor(th/b*a)
        else:
            th = floor(tw/a*b)
        # The package centers the rotated corners in the original frame.
        # Only the first header is passed its ordinal. Other slots receive a
        # boolean index (one for free rectangles, zero for small grid tiles).
        jitter = seed + int(turn == 1)
        dy, dx = (values[jitter % len(values)] for values in table['offsets'])
        x = center(gx, gw, tw, w, dx) - nearest(tw/2)
        y = center(gy, gh, th, h, dy) - nearest(th/2)
        if turn == 0 and th < gh-2:
            y = min(th/2 + 2, nearest(gh/2 + 2), nearest(h-th/2-1)) - nearest(th/2)
        corners = np.array([[0, 0, 1], [sw, 0, 1], [sw, sh, 1], [0, sh, 1]])
        quad = np.floor(corners @ matrix.T + 0.5) * [tw/a, th/b] + [x, y]
        if turn != 0 and not entries:
            empty[int(y):int(y)+th, int(x):int(x)+tw] = 0
        else:
            # OpenCV rounds Point2f to Point before testing the next empty cell.
            cv2.fillPoly(empty, [np.rint(quad).astype('int32')], 0)
        entries.append([ident, *(quad/[w, h]).ravel()])

    top = cv2.boundingRect(255-empty)[1]
    widest = 3*nearest(w/6)
    if top >= h/8:
        strip = min(top + nearest(nearest(h/8)/2), 0.3*h)
        rect = crop(nearest(w/2), nearest(strip/2), w*0.85, strip, w, h)
        widest = rect[2]
        place(rect, 0, 0, .99)
    while len(entries) < 4:
        rect = free_rectangle(empty, wide=not entries)
        if rect is None and not entries:
            rect = free_rectangle(empty)
        if not rect:
            break
        left, upper, right, lower = rect
        rw, rh = right-left, lower-upper
        if not ((rw > w/3 and rh > h/8) or (rh > h/4 and rw > w/8)):
            break
        cx, cy = nearest((left+right)/2), nearest((upper+lower)/2)
        group = group_index(rw/rh)
        if not entries:
            widest = rw
            box = crop(cx, cy, min(rw, w*.8), min(rh, h*.3), w, h)
            place(box, 0 if box[2] > w*.35 else group, 1, .99)
        else:
            place((cx, cy, rw, rh), group, 1, min(.97, .4*widest/rw))
    for row in range(8):
        y0, y1 = nearest(row*h/8), nearest((row+1)*h/8)
        for col in range(6):
            x0, x1 = nearest(col*w/6), nearest((col+1)*w/6)
            cell = empty[y0:y1, x0:x1]
            if not cell.size or cell.size-cv2.countNonZero(cell) > h*w/480:
                continue
            box = nearest((x0+x1)/2), nearest((y0+y1)/2), x1-x0, y1-y0
            place(box, 5, 2, choose(table['scale']))
            if len(entries) == MAX_STICKERS:
                return entries
    return entries


class DoodleTracker:
    def __init__(self, table):
        self.table = table
        self.reset()

    def reset(self):
        self.last = None

    def __call__(self, *, rgba):
        h, w = rgba.shape[:2]
        seed = int(rgba[0, 0, 2]) + 256*int(rgba[0, 1, 2])
        dist = int(rgba[0, 2, 2])
        if not 4 <= dist <= 20:
            raise ValueError('invalid doodle offset')
        matte = clean_matte(rgba[:, :, 0])
        header = np.zeros(8+MAX_STICKERS*9, '<f4')
        locations = np.zeros((MAX_POINTS, 2), '>u2')
        labels, ids = components(matte, 4, 95)
        if ids.size:
            person = (labels == ids[0]).astype('uint8')*255
            _, y, _, span = cv2.boundingRect(person)
            near, smooth = edges(person, dist)
            far, _ = edges(person, dist+8)
            outline = cv2.morphologyEx(smooth, cv2.MORPH_GRADIENT, np.ones((3, 3), np.uint8))
            header[3:6] = cv2.mean(rgba[:, :, 1], mask=outline)[0], 1-2*y/h, 1-2*(y+span)/h
            start = 0
            for k, points in enumerate((near, far)):
                count = min(len(points), MAX_POINTS-start)
                if count:
                    rows = np.arange(count)
                    order = (floor(1.6*count)-rows-1) % count
                    centers = sum(points[(order+i) % count] for i in range(-3, 4))/7
                    locations[start:start+count] = np.rint(centers * 65535/[w, h])
                    header[1+k] = count
                    start += count
        if rgba[0, 3, 2] or self.last is None:
            if not ids.size:
                filled = rgba[:, :, 0].copy()
                x, y = int(.2*w), int(.25*h)
                filled[y:y+int(.5*h), x:x+int(.6*w)] = 255
                matte = clean_matte(filled)
            labels, keep = components(matte, 8, 100)
            empty = (~np.isin(labels, keep)).astype('uint8')*255
            self.last = arrange(empty, self.table, seed)
        header[0] = len(self.last)
        if self.last:
            header[8:8+len(self.last)*9] = np.asarray(self.last).ravel()
        return header.tobytes()+locations.tobytes()


def main():
    root, *size = sys.argv[1:]
    w, h = map(int, size)
    validate_size(w, h)
    if min(w,h) < 4 or max(w,h) > 640:
        raise ValueError('invalid doodle matte size')
    cv2.setNumThreads(1)
    serve(source=sys.stdin.buffer, sink=sys.stdout.buffer, width=w, height=h,
          detect=DoodleTracker(load_table(root)), managed=True, encode=lambda packet: packet)


if __name__ == '__main__':
    main()
