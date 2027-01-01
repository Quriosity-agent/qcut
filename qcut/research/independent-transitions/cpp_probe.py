"""Compile and run standalone C++ and Metal assertions for the transition host."""

import os
from pathlib import Path
import shlex
import subprocess
import sys
import tempfile
from unittest import SkipTest


ROOT = Path(__file__).resolve().parent


def _run(source: str, language: str, *flags: str | Path) -> None:
    compiler = shlex.split(os.environ.get("CXX") or "c++")
    with tempfile.TemporaryDirectory() as folder:
        executable = Path(folder) / "probe"
        subprocess.run(
            [*compiler, "-std=c++20", "-Wall", "-Wextra", "-Werror", "-O2",
             "-I", ROOT, *flags, "-x", language, "-", "-o", executable],
            input=source, text=True, check=True, timeout=90,
        )
        result = subprocess.run([executable], timeout=30)
        if language == "objective-c++" and result.returncode == 77:
            raise SkipTest("Shared Metal textures unavailable")
        result.check_returncode()


def run_cpp_probe(source: str) -> None:
    _run(source, "c++")


def run_metal_probe(source: str, *, implementation: str, feature: str,
                    flags: tuple[str, ...] = ()) -> None:
    if sys.platform != "darwin":
        raise SkipTest("Metal requires macOS")
    _run(source, "objective-c++", f"-DQCUT_METAL_{feature}", "-fobjc-arc",
         "-framework", "Metal", "-framework", "Foundation", ROOT / implementation, *flags)
