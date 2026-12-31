"""The undeformed fisheye grid chooses its diagonals before the screen Y flip."""

import hashlib
import os
from pathlib import Path
import shlex
import subprocess
import tempfile
import unittest


PROBE = r"""
#include "ae-fisheye.hpp"
#include <bit>
#include <cstdio>

using qcut::transitions::ae::FisheyePlane;

void emit(float value) {
  const auto bits = std::bit_cast<std::uint32_t>(value);
  for (int shift = 0; shift < 32; shift += 8) std::putchar((bits >> shift) & 255);
}

int main() {
  const FisheyePlane grid;
  for (int y = grid.rows; y >= 0; --y) {
    for (const auto& point : grid.vertices[y]) {
      emit(point.x);
      emit(-point.y);
    }
  }
  for (int y = grid.rows - 1; y >= 0; --y)
    for (bool descending : grid.descending[y]) std::putchar(!descending);
}
"""


class FisheyeGridTests(unittest.TestCase):
    def test_model_space_positions_and_faces(self):
        with tempfile.TemporaryDirectory() as directory:
            binary = Path(directory) / "plane"
            compiler = shlex.split(os.environ.get("CXX") or "c++")
            subprocess.run(
                [*compiler, "-std=c++20", "-O3", "-Wall", "-Wextra", "-Werror",
                 "-I", Path(__file__).resolve().parent, "-x", "c++", "-", "-o", binary, "-lz"],
                input=PROBE, text=True, check=True, timeout=90, cwd=directory,
            )
            raw = subprocess.check_output([binary], cwd=directory, timeout=10)
        end = 102 * 52 * 2 * 4
        points, faces = raw[:end], raw[end:]
        self.assertEqual(len(faces), 101 * 51)
        self.assertEqual(faces.count(b"\0"), 1656)
        # Recorded from the indexed plane, with coincident seam vertices welded.
        self.assertEqual(hashlib.sha256(points).hexdigest(),
                         "f6bd0f3bbc27e287d80688e38246303a190049ef07f7b86499b1c4efe0020ccc")
        self.assertEqual(hashlib.sha256(faces).hexdigest(),
                         "5a98b2ecc80ac00f420be8d3e44fdd41c6374491ed9d7b2c05b2b7d72547ea24")
