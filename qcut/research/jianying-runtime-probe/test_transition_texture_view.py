"""Exercise the native transition texture view using synthetic, opaque ETC2 blocks."""
import os
import platform
from pathlib import Path
import struct
import subprocess
import tempfile
import unittest


PROBE = r'''
#include "transition-texture-view.h"
#include <iostream>
int main(int argc, char** argv) {
  @autoreleasepool {
    if (argc != 2) return 1;
    if (![MTLCreateSystemDefaultDevice() supportsFamily:MTLGPUFamilyApple1]) return 77;
    const std::filesystem::path original(argv[1]);
    std::filesystem::path staged;
    try {
      {
        jianying_probe::TransitionTextureView view(original);
        staged = view.path();
        if (staged == original) {
          const auto mode = std::getenv("JY_TRANSITION_TEXTURE_MODE");
          return mode && *mode ? 2 : 0;
        }
        auto feature = staged / "AmazingFeature";
        auto table = [NSData dataWithContentsOfFile:
            [NSString stringWithUTF8String:(feature / "image/colorsucai.png").c_str()]];
        auto bitmap = [NSBitmapImageRep imageRepWithData:table];
        if (bitmap.pixelsWide != 31 || bitmap.pixelsHigh != 445) return 3;
        NSUInteger pixel[4] = {};
        [bitmap getPixel:pixel atX:30 y:444];
        if (pixel[0] != 2 || pixel[1] != 2 || pixel[2] != 2 || pixel[3] != 255) return 4;
        std::ifstream script(feature / "lua/AnimScript.lua");
        std::string text;
        std::getline(script, text);
        if (text != "A.png|B.png") return 5;
        std::ifstream file(feature / "material/select.material", std::ios::binary);
        text.assign(std::istreambuf_iterator<char>(file), {});
        if (text != std::string("x.png\0y.png\0z.png", 17)) return 6;
      }
      return std::filesystem::exists(staged) ? 7 : 0;
    } catch (const std::exception& error) {
      std::cerr << error.what() << '\n';
      return 8;
    }
  }
}
'''


@unittest.skipUnless(platform.system() == "Darwin" and platform.machine() == "arm64",
                     "ETC2 hardware decoding requires Apple silicon")
class TextureViewTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        temp = tempfile.TemporaryDirectory()
        cls.addClassCleanup(temp.cleanup)
        root = Path(temp.name)
        source = root / "check.mm"
        source.write_text(PROBE)
        cls.binary = root / "check"
        subprocess.run(["xcrun", "clang++", "-std=c++20", "-fobjc-arc", "-Wall", "-Wextra",
                        "-Werror", "-I", str(Path(__file__).resolve().parent), str(source),
                        "-framework", "AppKit", "-framework", "Metal", "-o", str(cls.binary)],
                       check=True, timeout=90)

    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.package = self.root / "source"
        self.feature = self.package / "AmazingFeature"
        self.images = self.feature / "image"
        for name in ("lua", "material", "image"):
            (self.feature / name).mkdir(parents=True)
        (self.feature / "lua/AnimScript.lua").write_bytes(b"A.pkm|B.pkm")
        (self.feature / "material/select.material").write_bytes(b"x.pkm\0y.pkm\0z.pkm")
        self.plate("color", 2000, 1)
        self.plate("colorsucai", 31, 445)
        for ratio, w, h in [("1-1", 703, 21), ("3-4", 703, 21), ("4-3", 943, 23),
                            ("9-16", 703, 21), ("16-9", 1225, 23)]:
            for letter in "AB":
                self.plate(f"back/{ratio}/{ratio}{letter}", w, h)

    def plate(self, name, width, height):
        target = self.images / (name + ".pkm")
        target.parent.mkdir(parents=True, exist_ok=True)
        w, h = (width + 3) & ~3, (height + 3) & ~3
        block = bytes([255]) + bytes(15)
        target.write_bytes(struct.pack(">6s5H", b"PKM 20", 3, w, h, width, height)
                           + block * (w * h // 16))

    def check_view(self, expected=0, mode="thermal-etc2"):
        def snapshot():
            return {p: p.read_bytes() for p in self.package.rglob("*") if p.is_file()}

        before = snapshot()
        env = dict(os.environ, TMPDIR=str(self.root))
        if mode is not None:
            env["JY_TRANSITION_TEXTURE_MODE"] = mode
        else:
            env.pop("JY_TRANSITION_TEXTURE_MODE", None)
        result = subprocess.run([self.binary, self.package], env=env, timeout=30, capture_output=True)
        if result.returncode == 77:
            self.skipTest("No Apple GPU")
        self.assertEqual(result.returncode, expected, result.stderr.decode())
        self.assertEqual(before, snapshot())
        self.assertEqual(list(self.root.glob("qcut-transition-*")), [])
        return result.stderr.decode()

    def test_plain_and_decoded_views(self):
        self.check_view(mode=None)
        self.check_view(mode="")
        self.check_view()

    def test_reject_unknown_texture_mode(self):
        error = self.check_view(expected=8, mode="thermal_etc2")
        self.assertIn("JY_TRANSITION_TEXTURE_MODE", error)

    def test_invalid_block_payload(self):
        self.plate("color", 1999, 1)
        self.check_view(expected=8)
        (self.images / "color.pkm").write_bytes(b"PKM 20")
        self.check_view(expected=8)

    def test_unknown_material_revision(self):
        (self.feature / "material/select.material").write_bytes(b"other.pkm")
        self.check_view(expected=8)

    def test_link_cannot_target_a_file_outside_the_view(self):
        target = self.root / "external.png"
        target.write_bytes(b"untouched")
        (self.images / "color.png").symlink_to(target)
        self.check_view(expected=8)
        self.assertEqual(target.read_bytes(), b"untouched")
