"""Compile and run standalone C++ assertions against the transition headers."""

import os
from pathlib import Path
import shlex
import subprocess
import tempfile


def run_cpp_probe(source: str) -> None:
    compiler = shlex.split(os.environ.get("CXX") or "c++")
    with tempfile.TemporaryDirectory() as folder:
        executable = Path(folder) / "probe"
        subprocess.run(
            [*compiler, "-std=c++20", "-Wall", "-Wextra", "-Werror", "-O2",
             "-I", Path(__file__).resolve().parent, "-x", "c++", "-", "-o", executable],
            input=source, text=True, check=True, timeout=90,
        )
        subprocess.run([executable], check=True, timeout=30)
