"""Probe a local QCut filter bridge with a single v5.0 package. Keep artifacts outside the repo."""

import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess

from verify_filter_v50 import verify_capture

SOURCE = Path(__file__).resolve().parent
BYTE_NN = "febfce4549cd6337c232c22ed00463a54cda7b255c4961426a33bfc78542b863"
SKIN_V50 = "dcfc109297b1db0605fcd3bc4e13b5ec7e0ca5a0107557f70ef97a8a3d8ded0b"


def compile_observer(*, out, env):
    base = (SOURCE / "bytenn-input-capture.cpp").read_text()
    anchor = "const unsigned int index = captureIndex.fetch_add(1);"
    if base.count(anchor) != 1:
        raise RuntimeError("unexpected ByteNN observer version")
    extension = anchor + "\n    if (index && !tensorIndex) readPreviousSkinStep(engine);"
    source = '#include "filter-v50-observer.h"\n' + base.replace(anchor, extension)
    library = out / "observer.dylib"
    subprocess.run(
        ["clang++", "-std=c++17", "-dynamiclib", "-O2", "-I", SOURCE, "-x", "c++",
         "-", "-o", library],
        cwd=out, env=env, input=source, text=True, check=True, timeout=120,
    )
    return library


def measure(*, bridge, runtime, package, frames, sentinel, out, refreshes, capture_inputs=False):
    frameworks = runtime / "Frameworks"
    bytenn = frameworks / "libbytenn.dylib"
    if hashlib.sha256(bytenn.read_bytes()).hexdigest() != BYTE_NN:
        raise ValueError("unrecognized ByteNN binary")
    if hashlib.sha256((package / "tt_skin_seg_v5.0.model").read_bytes()).hexdigest() != SKIN_V50:
        raise ValueError("expected the observed v5.0 package model")
    files = [*frames, sentinel]
    if any(any(ch in str(path) for ch in "\t\r\n") for path in [*files, out]):
        raise ValueError("bridge paths cannot contain tabs or line breaks")
    if not 1 <= refreshes <= len(frames) <= 256:
        raise ValueError("expected 1 to 256 frames and a valid count of refreshes")
    out.mkdir(mode=0o700, parents=True, exist_ok=False)
    env = dict(os.environ, HOME=str(out), TMPDIR=str(out), CFFIXED_USER_HOME=str(out),
               CLANG_MODULE_CACHE_PATH=str(out / "modules"))
    observer = compile_observer(out=out, env=env)
    env.update(DYLD_LIBRARY_PATH=str(frameworks), DYLD_INSERT_LIBRARIES=str(observer),
               JY_BYTENN_LIBRARY=str(bytenn), JY_BYTENN_CAPTURE_DIR=str(out),
               JY_BYTENN_CAPTURE_PAYLOAD="1" if capture_inputs else "0")
    argv = [bridge, frameworks / "libcccreator.dylib", runtime / "Models", package,
            out / "first.ppm", "core32", "--input", frames[0], "--inspect-skin-result", "--server"]
    requests = [
        f"render\t{i+1}\t{(60+i)/30}\t{frame}\t{out}/last.ppm\t{out}/{i}.pgm"
        for i, frame in enumerate(files)
    ]
    with (out / "log.txt").open("wb") as log:
        subprocess.run(argv, cwd=out, env=env, stdout=log, stderr=subprocess.STDOUT, timeout=180,
                       input=("\n".join(requests) + "\nshutdown\n").encode(), check=True)
    data = (out / "log.txt").read_bytes()
    if data.count(b"QCUT\tRESULT") != len(files) or b"there are not model named [SkinSeg_async]" not in data:
        raise RuntimeError("missing v5.0 result or asynchronous availability evidence")
    if b"Run ByteNN with CPU forward type" not in data:
        raise RuntimeError("expected CPU execution")
    if data.count(b"OBSERVATION ") != refreshes:
        raise RuntimeError("wrong capture count, check refresh schedule and sentinel frame")
    calls = (out / "capture.log").read_text().splitlines()
    trace = [line.split() for line in calls if line.startswith("bytenn[")]
    if len(trace) != refreshes + 1 or any(len(parts) != 7 for parts in trace):
        raise RuntimeError("unexpected inference count")
    signatures = {tuple(parts[1:6]) for parts in trace}
    if len(signatures) != 1 or trace[0][2:4] != ["tensor=0", "type=1"]:
        raise RuntimeError("expected one integer engine with fixed input geometry")
    layers = [match.decode().split()[1:] for match in re.findall(rb"COUNTS [^\n]+", data)]
    (out / "metadata.json").write_text(json.dumps(layers, indent=2))
    return verify_capture(folder=out, refreshes=refreshes)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for key in ("bridge", "runtime", "package", "out", "sentinel"):
        parser.add_argument("--" + key, type=lambda value: Path(value).resolve(), required=True)
    parser.add_argument("--refreshes", type=int, required=True)
    parser.add_argument("--capture-inputs", action="store_true",
                        help="Keep signed BGR inputs locally for independent network verification")
    parser.add_argument("frames", nargs="+", type=lambda value: Path(value).resolve())
    print(json.dumps(measure(**vars(parser.parse_args())), indent=2))
