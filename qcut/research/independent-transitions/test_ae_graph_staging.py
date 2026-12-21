"""Build-only checks for the standalone transition graph bundle."""

import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

from test_ae_media import MediaFixture

HERE = Path(__file__).resolve().parent
SCRIPT = HERE.parents[1] / "scripts/stage_transition_graphs.py"
PRESETS = {
    "ae-horizontal-flip", "ae-instant-camera", "ae-wave-blur", "ae-halo-fade",
    "ae-page-drop", "ae-glitch-collage", "ae-shake-dolly", "ae-fusion-iris",
    "ae-depth-shake", "ae-depth-turn", "ae-scene-transfer", "ae-screen-orbit",
    "ae-smoke-burst", "ae-pop-card", "ae-bounce-glow", "ae-instant-photo", "ae-comic-sheet",
}


@unittest.skipUnless(os.name == "posix", "The staged host runs on macOS")
class GraphStaging(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory(prefix="graph bundle ")
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.host = self.root / "bin/host"
        self.host.parent.mkdir()
        self.output = self.host.parent / "transition-graphs"
        self.private = self.root / "local"
        self.private.mkdir()
        (self.private / "private.qcae").write_bytes(b"local texture")
        self.host.write_text(f"""#!{sys.executable} -ISB
import os, sys
from pathlib import Path
packs = Path(os.environ["QCUT_TRANSITION_MEDIA_ROOT"])
assert Path.home().resolve() == Path.cwd()
assert packs.resolve().parent == Path.cwd()
assert "PRIVATE_SENTINEL" not in os.environ
assert sys.argv[1] == "--check-presets"
assert set(sys.argv[2:]) == {{p.stem for p in packs.iterdir()}}
Path(__file__).with_suffix(".checked").write_text(" ".join(sys.argv[2:]))
""")
        self.host.chmod(0o755)

    def stage(self, *, success):
        result = subprocess.run(
            [sys.executable, "-I", "-B", "-S", SCRIPT, "--host", self.host],
            env={**os.environ, "HOME": str(self.private), "PRIVATE_SENTINEL": "1",
                 "QCUT_TRANSITION_MEDIA_ROOT": str(self.private)},
            capture_output=True, text=True, timeout=15)
        self.assertEqual(result.returncode == 0, success, result.stderr)
        self.assertEqual((self.private / "private.qcae").read_bytes(), b"local texture")
        self.assertEqual(set(self.root.iterdir()), {self.private, self.host.parent})

    def test_stdlib_build_and_isolated_probe(self):
        self.stage(success=True)
        checked = self.host.with_suffix(".checked").read_text().split()
        self.assertCountEqual(checked, PRESETS)
        self.assertEqual({path.name for path in self.output.iterdir()},
                         {name + ".qcae" for name in PRESETS})
        expected = self.root / "compare"
        subprocess.run([sys.executable, "-E", "-S", "-B", HERE / "import_ae_media.py",
                        "--graphs-only", "--output", expected],
                       check=True, stdout=subprocess.DEVNULL, timeout=15)
        for graph in self.output.iterdir():
            self.assertEqual(graph.read_bytes(), (expected / graph.name).read_bytes())
            self.assertEqual(graph.read_bytes()[128:].splitlines()[0].split()[4], b"0")

    def test_probe_failure_preserves_previous_bundle(self):
        self.output.mkdir()
        graph = self.output / "ae-bounce-glow.qcae"
        graph.write_bytes(b"stale")
        self.host.write_text("#!/bin/sh\nexit 1\n")
        self.stage(success=False)
        self.assertEqual(graph.read_bytes(), b"stale")

    def test_stale_graph_is_replaced_only_after_success(self):
        self.output.mkdir()
        graph = self.output / "ae-bounce-glow.qcae"
        graph.write_bytes(b"stale")
        self.stage(success=True)
        self.assertTrue(graph.read_bytes().startswith(b"QCUTAE1 ae-bounce-glow "))

    def test_unexpected_file_and_symlinks_block_publication(self):
        self.output.mkdir()
        for name in ("private.qcae", ".hidden"):
            path = self.output / name
            path.write_bytes(b"private")
            self.stage(success=False)
            self.assertEqual(path.read_bytes(), b"private")
            self.assertEqual(list(self.output.iterdir()), [path])
            path.unlink()
        link = self.output / "ae-bounce-glow.qcae"
        link.symlink_to(self.private / "private.qcae")
        self.stage(success=False)
        self.assertTrue(link.is_symlink())
        link.unlink()
        self.output.rmdir()
        self.output.symlink_to(self.private, target_is_directory=True)
        self.stage(success=False)
        self.assertTrue(self.output.is_symlink())


@unittest.skipUnless(sys.platform == "darwin", "Graph lookup uses the macOS host location")
class BundleLookup(MediaFixture):
    def test_clean_home_and_isolated_override(self):
        host = self.root / "bin/qcut-transition-host"
        host.parent.mkdir()
        shutil.copy2(self.binary, host)
        subprocess.run([sys.executable, "-I", "-B", "-S", SCRIPT, "--host", host],
                       check=True, timeout=30, capture_output=True)
        home = self.root / "empty"
        home.mkdir()
        args = [host, "--check-presets", *sorted(PRESETS)]
        subprocess.run(args, env={"HOME": str(home)}, check=True, timeout=30)
        isolated = subprocess.run(args, env={"HOME": str(home), "QCUT_TRANSITION_MEDIA_ROOT": str(home)},
                                  capture_output=True, timeout=30)
        self.assertNotEqual(isolated.returncode, 0)
        self.assertIn(b"Missing QCut transition media", isolated.stderr)
        self.assertFalse(list(home.iterdir()))
