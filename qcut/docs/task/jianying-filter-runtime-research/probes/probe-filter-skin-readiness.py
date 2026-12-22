"""Trace the native backend handoff with the QCut CGL probe. Local PPM/PGM artifacts only."""
import argparse
from fractions import Fraction
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile


def digest(*, path):
    with path.open("rb") as source:
        return hashlib.file_digest(source, "sha256").hexdigest()


def frame_rate(value):
    if not re.fullmatch(r"[0-9]{1,12}(?:[./][0-9]{1,12})?", value):
        raise argparse.ArgumentTypeError("expected a decimal or rational frame rate")
    try:
        rate = Fraction(value)
    except ZeroDivisionError as exc:
        raise argparse.ArgumentTypeError("frame rate has a zero denominator") from exc
    if rate <= 0:
        raise argparse.ArgumentTypeError("frame rate must be positive")
    return rate


def trace(*, lines, count, resource_timeout_us=None):
    wait_us = None
    # The bootstrap image is also the first submitted image.
    frame = None
    latched = None
    completed = 0
    available = False
    started = False
    stopped = False
    events = []
    for line in lines:
        if "ByteNN finish init with backend 10" in line:
            available = True
            events.append("loaded")
        if "skin_seg coreml is Ready!" in line:
            if latched is not None or (started and frame is None):
                raise ValueError("Ambiguous Core ML handoff")
            latched = frame if started else 0
            events.append("latched")
        if not line.startswith("QCUT\t"):
            continue
        fields = line.split("\t")
        if stopped or len(fields) < 3:
            raise ValueError("Malformed bridge trace")
        kind = fields[1]
        if kind == "RESOURCE":
            if (started or wait_us is not None or resource_timeout_us is None or len(fields) != 5 or
                    fields[2] != str(resource_timeout_us) or not re.fullmatch(r"[0-9]+", fields[3]) or
                    fields[4] != "0"):
                raise ValueError("Unexpected or failed resource wait")
            wait_us = int(fields[3])
        elif kind == "READY":
            if resource_timeout_us is not None and wait_us is None:
                raise ValueError("Missing resource wait")
            if started or fields[2:] != ["1"]:
                raise ValueError("Unexpected bridge handshake")
            started = True
        elif kind == "SKIN_BEGIN":
            if not started or frame is not None or int(fields[2]) != completed + 1:
                raise ValueError("Bad algorithm request order")
            frame = completed
        elif kind == "SKIN_END":
            if frame is None or int(fields[2]) != frame + 1:
                raise ValueError("Bad algorithm response order")
            frame = None
        elif kind == "RESULT":
            if frame is not None or fields[2:] != [str(completed + 1), "0"]:
                raise ValueError("Bridge render did not complete")
            completed += 1
        elif kind == "STOPPED":
            if not started or completed != count or frame is not None or fields[2:] != ["0"]:
                raise ValueError("Premature bridge shutdown")
            stopped = True
        elif kind == "ERROR":
            raise ValueError("Bridge rejected a render request")
        events.append(line[5:])
    expected = [f"SKIN_{edge}\t{i+1}" for i in range(count) for edge in ("BEGIN", "END")]
    if not stopped or completed != count or [e for e in events if e.startswith("SKIN_")] != expected:
        raise ValueError("Incomplete algorithm trace")
    info = {"events": events, "loaded": available, "latchedAfterIndex": latched}
    if wait_us is not None:
        info.update(resourceTimeoutUs=resource_timeout_us, resourceWaitUs=wait_us)
    return info


def capture(*, options):
    root = options.runtime.resolve()
    paths = [p.resolve(strict=True) for p in options.input]
    out = options.output.resolve()
    if any(set(str(p)) & set("\t\n\r") for p in [out, *paths]):
        raise ValueError("Paths must be single protocol fields")
    out.mkdir(parents=True, exist_ok=False, mode=0o700)
    command = [
        options.bridge.resolve(strict=True), root / "Frameworks/libcccreator.dylib",
        root / "Models", options.package.resolve(strict=True), out / "bootstrap.ppm",
        "core32", "--server", "--input", paths[0], "--inspect-skin-result",
        "--trace-skin-ready", str(options.warmups), str(options.interval_ms),
    ]
    if options.resource_timeout_us is not None:
        command.extend(["--resource-timeout-us", str(options.resource_timeout_us)])
    requests = [
        f"render\t{i+1}\t{float(i / options.fps)}\t{path}\t{out}/{i}.ppm\t{out}/{i}.pgm\n"
        for i, path in enumerate(paths)
    ]
    # Core ML may stage transient model files beside its cache.
    with tempfile.TemporaryDirectory(dir=out) as scratch, (out / "host.log").open("wb") as log:
        env = dict(os.environ, TMPDIR=scratch, HOME=scratch, CFFIXED_USER_HOME=scratch,
                   DYLD_LIBRARY_PATH=str(root / "Frameworks"))
        subprocess.run(command, cwd=scratch, env=env, input=("".join(requests) + "shutdown\n").encode(),
                       stdout=log, stderr=subprocess.STDOUT, check=True, timeout=30 + 20 * len(paths))
    lines = (out / "host.log").read_text(errors="replace").splitlines()
    info = trace(lines=lines, count=len(paths), resource_timeout_us=options.resource_timeout_us)
    info["warmups"] = options.warmups
    info["intervalMs"] = options.interval_ms
    info["fps"] = str(options.fps)
    info["frames"] = [
        {"inputPpm": digest(path=path), "outputPpm": digest(path=out / f"{i}.ppm"),
         "maskPgm": digest(path=out / f"{i}.pgm")} for i, path in enumerate(paths)
    ]
    (out / "trace.json").write_text(json.dumps(info, indent=2) + "\n")
    print(json.dumps(info))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for key in ("bridge", "runtime", "package", "output"):
        parser.add_argument(f"--{key}", type=Path, required=True)
    parser.add_argument("--input", type=Path, nargs="+", required=True, help="P6 PPM files in playback order")
    parser.add_argument("--resource-timeout-us", type=int,
                        help="Wait for effect resources before bootstrap, independent of Core ML readiness")
    parser.add_argument("--warmups", type=int, default=20)
    parser.add_argument("--interval-ms", type=int, default=50)
    parser.add_argument("--fps", type=frame_rate, default="30", help="Constant rate, e.g. 24 or 30000/1001")
    options = parser.parse_args()
    if options.resource_timeout_us is not None and not 1 <= options.resource_timeout_us <= 5_000_000:
        parser.error("expected 1..5000000 microseconds")
    minimum = 0 if options.resource_timeout_us is not None else 1
    if not minimum <= options.warmups <= 40 or not 0 <= options.interval_ms <= 500:
        parser.error(f"expected {minimum}..40 warmups and 0..500 ms")
    capture(options=options)


if __name__ == "__main__":
    main()
