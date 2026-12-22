"""Measure a fresh QCut Core ML worker against a probe-filter-skin-readiness.py capture.

Use the independent Python environment. Supply --host and --graph together for a
second, untimed full-strength Metal RGB comparison using the measured masks.
"""
import argparse
import asyncio
from contextlib import asynccontextmanager
import hashlib
import json
import os
from pathlib import Path
import re
import runpy
import struct
import sys
import tempfile

import numpy as np

READINESS = runpy.run_path(str(Path(__file__).with_name("probe-filter-skin-readiness.py")))
WORKER = Path(__file__).resolve().parents[4] / "research/independent-beauty/research/filter_skin_worker.py"
HEADER = struct.Struct("<II")
PIXELS = 1920 * 1080


def sha256(data):
    return hashlib.sha256(data).hexdigest()


def read_image(*, path, expected, mask=False):
    if path.stat().st_size > 32 + (128 * 256 if mask else PIXELS * 3):
        raise ValueError(f"Image exceeds the worker limit: {path.name}")
    data = path.read_bytes()
    if sha256(data) != expected:
        raise ValueError(f"Capture hash mismatch: {path.name}")
    magic = b"P5" if mask else b"P6"
    header = re.match(magic + rb"\n([0-9]{1,4}) ([0-9]{1,4})\n255\n", data)
    if header is None:
        raise ValueError(f"Unexpected Netpbm header: {path.name}")
    width, height = map(int, header.groups())
    small, large = sorted((width, height))
    if small < 1 or large > 4096 or width * height > PIXELS:
        raise ValueError("Invalid frame dimensions")
    if mask and (small != 128 or large > 256 or large % 16):
        raise ValueError("Invalid mask dimensions")
    shape = (height, width) if mask else (height, width, 3)
    return np.frombuffer(data, np.uint8, offset=header.end()).reshape(shape)


def load_capture(*, folder, inputs):
    meta = json.loads((folder / "trace.json").read_text())
    if not inputs or len(inputs) != len(meta["frames"]):
        raise ValueError("Capture and input lengths differ")
    observed = READINESS["trace"](lines=(folder / "host.log").read_text(errors="replace").splitlines(),
                                  count=len(inputs))
    if any(meta[key] != value for key, value in observed.items()):
        raise ValueError("Capture trace differs from native events")
    # Older captures always submitted requests at 30 fps.
    fps = READINESS["frame_rate"](meta.get("fps", "30"))
    if fps < 1 or fps > 240:
        raise ValueError("Expected a playback rate between 1 and 240 fps")

    # Keep disk reads and color conversion out of the readiness race.
    frames = []
    size = 0
    for i, (path, row) in enumerate(zip(inputs, meta["frames"], strict=True)):
        rgb = read_image(path=path, expected=row["inputPpm"])
        native = read_image(path=folder / f"{i}.ppm", expected=row["outputPpm"])
        mask = read_image(path=folder / f"{i}.pgm", expected=row["maskPgm"], mask=True)
        if native.shape != rgb.shape:
            raise ValueError("Native output dimensions differ from input")
        rgba = np.full((*rgb.shape[:2], 4), 255, np.uint8)
        rgba[..., :3] = rgb
        size += rgba.nbytes + mask.nbytes + native.nbytes
        if size > 512 * 1024 * 1024:
            raise ValueError("Capture exceeds 512 MiB preload budget")
        frames.append((rgba, native, mask))
    return meta, fps, frames


@asynccontextmanager
async def process(*, args, scratch):
    env = {k: v for k, v in os.environ.items()
           if not k.startswith(("DYLD_", "LD_")) and k not in ("PYTHONPATH", "PYTHONHOME")}
    env.update(TMPDIR=scratch, HOME=scratch, CFFIXED_USER_HOME=scratch, PYTHONDONTWRITEBYTECODE="1")
    child = await asyncio.create_subprocess_exec(*args, cwd=scratch, env=env,
                                                 stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE)
    try:
        yield child
        child.stdin.close()
        async with asyncio.timeout(30):
            if await child.stdout.read(1) or await child.wait():
                raise RuntimeError("Unexpected trailing bytes or nonzero child status")
    finally:
        if child.returncode is None:
            child.kill()
            await child.communicate()


async def measure(*, args, scratch, frames, fps):
    results = []
    now = asyncio.get_running_loop().time
    start = now()
    async with process(args=args, scratch=scratch) as child:
        for i, (rgba, _, native_mask) in enumerate(frames):
            # Anchor playback to the first reply so import time cannot cause a catch-up burst.
            if i:
                await asyncio.sleep(max(0, origin + float(i / fps) - now()))
            sent = now()
            async with asyncio.timeout(30 if i else 120):
                child.stdin.write(HEADER.pack(*rgba.shape[1::-1]))
                child.stdin.write(memoryview(rgba).cast("B"))
                await child.stdin.drain()
                raw = await child.stdout.readexactly(HEADER.size)
                if HEADER.unpack(raw) != native_mask.shape[::-1]:
                    raise ValueError("Worker mask dimensions differ from capture")
                mask = await child.stdout.readexactly(native_mask.nbytes)
            end = now()
            if not i:
                origin = end
            results.append((mask, {"index": i, "sentMs": (sent - start) * 1000,
                                   "replyMs": (end - start) * 1000, "latencyMs": (end - sent) * 1000}))
    return results


def compare(*, actual, native):
    if actual.shape != native.shape:
        raise ValueError("Mismatched dimensions")
    difference = np.abs(actual.astype(np.int16) - native)
    return {"sha256": sha256(actual.tobytes()), "peak": int(difference.max()),
            "mae": float(difference.mean()), "changed": int(np.count_nonzero(difference))}


async def render(*, host, graph, scratch, frames, measured):
    async with process(args=[host.resolve(strict=True), "--graph", "64"], scratch=scratch) as child:
        async with asyncio.timeout(30):
            child.stdin.write(graph)
            await child.stdin.drain()
            if await child.stdout.readexactly(4) != struct.pack("<I", 0x51464D33):
                raise ValueError("Expected a dual-LUT Metal graph")
        for (rgba, native, reference), (mask, row) in zip(frames, measured, strict=True):
            async with asyncio.timeout(30):
                child.stdin.write(struct.pack("<IIf", *rgba.shape[1::-1], 1.0))
                child.stdin.write(memoryview(rgba).cast("B"))
                child.stdin.write(HEADER.pack(*reference.shape[::-1]) + mask)
                await child.stdin.drain()
                raw = await child.stdout.readexactly(rgba.nbytes)
            actual = np.frombuffer(raw, np.uint8).reshape(rgba.shape)
            rgb = compare(actual=actual[..., :3], native=native)
            opaque = bool(np.all(actual[..., 3] == 255))
            row.update(rgb=rgb, opaque=opaque, passed=opaque and rgb["peak"] <= 4 and rgb["mae"] <= .25)


async def verify(*, options):
    if bool(options.graph) != bool(options.host):
        raise ValueError("Supply both --host and --graph for RGB verification")
    meta, fps, frames = load_capture(folder=options.capture, inputs=options.input)
    command = [sys.executable, "-B", "-s", options.worker.resolve(strict=True), str(options.short),
               options.runtime.resolve(strict=True), "coreml"]
    if not options.offline:
        command.append("--async-init")
    summary = {"mode": "offline" if options.offline else "live", "short": options.short,
               "fps": str(fps), "count": len(frames), "nativeLatchedAfterIndex": meta["latchedAfterIndex"],
               "nativeWarmups": meta["warmups"], "nativeIntervalMs": meta["intervalMs"]}
    options.output.mkdir(mode=0o700, parents=True, exist_ok=False)
    with tempfile.TemporaryDirectory(dir=options.output.resolve()) as scratch:
        measured = await measure(args=command, scratch=scratch, frames=frames, fps=fps)
        for (_, _, ref), (mask, row) in zip(frames, measured, strict=True):
            row["mask"] = compare(actual=np.frombuffer(mask, np.uint8).reshape(ref.shape), native=ref)
        rows = [row for _, row in measured]
        summary.update(firstReplyMs=rows[0]["replyMs"], maskPeak=max(row["mask"]["peak"] for row in rows),
                       maskWorstMae=max(row["mask"]["mae"] for row in rows))
        if options.graph:
            graph = options.graph.read_bytes()
            await render(host=options.host, graph=graph, scratch=scratch, frames=frames, measured=measured)
            summary.update(graphSha256=sha256(graph), rgbPassed=sum(row["passed"] for row in rows),
                           rgbPeak=max(row["rgb"]["peak"] for row in rows),
                           rgbWorstMae=max(row["rgb"]["mae"] for row in rows))
    report = dict(summary, frames=rows)
    (options.output / "metrics.json").write_text(json.dumps(report, indent=2) + "\n")
    return summary


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for key in ("capture", "runtime", "output"):
        parser.add_argument(f"--{key}", type=Path, required=True)
    parser.add_argument("--worker", type=Path, default=WORKER)
    parser.add_argument("--input", type=Path, nargs="+", required=True, help="Original P6 frames in capture order")
    parser.add_argument("--short", type=int, choices=(128, 360), required=True)
    parser.add_argument("--offline", action="store_true", help="Measure the deterministic export path")
    parser.add_argument("--graph", type=Path, help="Serialized independent dual-LUT graph")
    parser.add_argument("--host", type=Path, help="QCut independent Metal host")
    print(json.dumps(asyncio.run(verify(options=parser.parse_args())), indent=2))
