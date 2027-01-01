"""Procedural geometry tests for peeling, pose selection, depth and projected shadows."""

import os
from pathlib import Path
import shlex
import subprocess
import sys
import unittest
from unittest.mock import patch

from test_ae_media import A, B, MediaFixture, np


@unittest.skipIf(np is None, "Requires NumPy and Pillow")
class PeelTests(MediaFixture):
    def mesh(self, *, mask=255, mask_region=None, width=1080, reverse=False, invalid=False,
             tangent=None, normal_width=1024):
        from PIL import Image

        self.recipe = dict(id="seq-unit", mode="peel", frames=83,
                           resourceId="123", packageHash="a" * 32)
        folder = self.resource.parent / "image"
        folder.mkdir(exist_ok=True)
        image = Image.new("L", (width, 1080), mask)
        if mask_region is not None:
            image.paste(255, mask_region)
        image.save(folder / "shadowMask.png")

        if tangent is not None:
            texture = self.resource.parent / "effects/LumiVAT/texture"
            texture.mkdir(parents=True, exist_ok=True)
            normal = Image.new("RGB", (normal_width, 1024), (128, 128, 255))
            normal.paste((128, 255, 128), (0, 512, normal_width, 1024))
            normal.save(texture / "Fabric_006_NORM.jpg")

        def poses():
            vertices = np.zeros((3178, 3, 8 if tangent is None else 11), dtype="<f4")
            vertices[..., 6:8] = .5
            if tangent is not None:
                vertices[..., 7] = .25
                vertices[..., 8:] = tangent
            triangle = np.array([(-.18, -.25), (.18, -.25), (0, .22)])
            for index in range(83):
                vertices[:2, :, :3] = 0
                vertices[..., 5] = 0 if invalid else 1
                if index == 20:
                    vertices[0, :, :2] = triangle
                if index == 41:
                    front, back = (1, 0) if reverse else (0, 1)
                    vertices[:2, :, :2] = triangle
                    vertices[front, :, 2] = .12
                    vertices[back, :, 5] = -1
                if index == 62:
                    vertices[0, :, :2] = triangle
                    vertices[0, 2, 2] = .7
                yield vertices.view(np.uint8).reshape(3178, -1, 4)

        with patch("import_ae_peel.peel_frames", return_value=poses()):
            self.build(replace=True)

    def pixels(self, colors=(A, B)):
        self.render("seq-unit", n=9, width=160, height=90, colors=colors)
        return np.frombuffer((self.root / "seq-unit.rgba").read_bytes(),
                             dtype=np.uint8).reshape(9, 90, 160, 4)

    def test_pose_index_and_near_plane_clip(self):
        self.mesh()
        frames = self.pixels()
        for index in (1, 3, 5, 7):
            self.assertTrue((frames[index] == B).all())
        for index in (2, 4, 6):
            self.assertGreater(frames[index, 45, 80, 0], 80)
            self.assertEqual(tuple(frames[index, 0, 0]), B)
        self.assertGreater(frames[6, 0, 80, 0], 80)
        self.assertEqual(tuple(frames[2, 0, 80]), B)

    def test_nearer_lit_face_wins_in_both_orders(self):
        self.mesh()
        first = self.pixels()[4]
        self.mesh(reverse=True)
        second = self.pixels()[4]
        self.assertGreater(first[45, 80, 0], 150)
        np.testing.assert_array_equal(first, second)

    @unittest.skipUnless(sys.platform == "darwin", "Metal requires macOS")
    def test_metal_depth_ties_viewport_and_translucent_fallback(self):
        self.mesh(mask=0)
        root = Path(__file__).resolve().parent
        probe = self.root / "peel-raster"
        source = r"""
#include "sequence-peel.hpp"
#include "ae-metal.hpp"
#include <cassert>

using namespace qcut::transitions;

int main() {
  if (!ae::supportsSharedTextures(MTLCreateSystemDefaultDevice())) return 77;
  ae::MediaArchive archive("seq-unit");
  int count, offset, split;
  double cut;
  std::string kind;
  archive.record(kind, count, offset, split, cut);
  auto plate = archive.readTexture();
  Peel peel(archive);
  archive.finishIndex();
  for (Sampler grid : {Sampler(256, 144), Sampler(181, 321)}) {
    ae::peelFrame(archive, plate, .5, peel.vertices_);
    auto& mesh = peel.vertices_;
    std::vector<std::uint8_t> src(grid.width * grid.height * 4, 255);
    const auto center = 4 * (grid.height / 2 * grid.width + grid.width / 2);
    auto draw = [&] {
      peel.sheet_.assign(src.size(), 0);
      assert(peel.rasterMetal(grid, src, .5));
      assert(peel.sheet_[3] == 0 && peel.sheet_[center + 3] == 255);
      return peel.sheet_[center];
    };
    for (int i = 0; i < 3; ++i) mesh[i].z = 0;
    // Equal depth retains the first face. A closer face wins even when submitted last.
    const int front = draw();
    for (int i = 0; i < 3; ++i) std::swap(mesh[i], mesh[i + 3]);
    assert(draw() + 50 < front);
    for (int i = 3; i < 6; ++i) mesh[i].z = .12f;
    assert(draw() > 150);
    src.back() = 254;
    assert(!peel.rasterMetal(grid, src, .5));
  }
}
"""
        subprocess.run([
            *shlex.split(os.environ.get("CXX") or "c++"), "-std=c++20", "-O2",
            "-Wall", "-Wextra", "-Werror", "-I", root, "-DQCUT_METAL_PEEL",
            "-fobjc-arc", "-framework", "Metal", "-framework", "Foundation", "-lz",
            root / "peel-raster.mm", "-fno-access-control", "-x", "objective-c++",
            "-", "-o", probe,
        ], input=source, text=True, check=True, timeout=90)
        result = subprocess.run([probe], env=self.env, timeout=30)
        if result.returncode == 77:
            self.skipTest("Shared Metal textures unavailable")
        result.check_returncode()

    def test_transparent_folds_keep_earlier_visible_fragments(self):
        colors = ((40, 0, 0, 64), (0, 0, 0, 0))
        self.mesh(mask=0)
        near_first = self.pixels(colors)[4, 45, 80, 3]
        self.mesh(mask=0, reverse=True)
        far_first = self.pixels(colors)[4, 45, 80, 3]
        self.assertGreater(far_first, near_first)
        self.assertLess(far_first, 255)

    def test_shadow_mask_only_affects_background(self):
        self.mesh(mask=0)
        unshadowed = self.pixels()[2]
        self.mesh(mask=255)
        shaded = self.pixels()[2]
        self.assertTrue((unshadowed[..., 2] >= shaded[..., 2]).all())
        self.assertGreater((unshadowed[..., 2] > shaded[..., 2]).sum(), 150)
        np.testing.assert_array_equal(unshadowed[45, 80], shaded[45, 80])

        # The shadow offset adds two mask texels in X and subtracts two in Y.
        # The resulting boundaries cross columns 79/80 and rows 85/86 on a 160x90 frame.
        self.mesh(mask=0, mask_region=(544, 0, 1080, 1025))
        cropped = self.pixels()[2]
        expected = unshadowed.copy()
        expected[:86, 80:] = shaded[:86, 80:]
        np.testing.assert_array_equal(cropped, expected)
        self.assertLess(cropped[85, 80, 2], cropped[85, 79, 2])
        self.assertLess(cropped[85, 80, 2], cropped[86, 80, 2])

    def test_fabric_uses_interpolated_basis_and_flipped_atlas_v(self):
        self.mesh(tangent=(1, 0, 0))
        forward = self.pixels()
        self.mesh(tangent=(-1, 0, 0))
        reversed_basis = self.pixels()
        for index in (4, 6):
            self.assertGreater(int(forward[index, 45, 80, 1]) - int(reversed_basis[index, 45, 80, 1]), 8)
        np.testing.assert_array_equal(forward[..., 3], reversed_basis[..., 3])

    def test_reject_incomplete_fabric_basis_and_texture(self):
        self.mesh(tangent=(0, 0, 1))
        self.probe_failure("seq-unit")
        with self.assertRaisesRegex(ValueError, "normal texture dimensions"):
            self.mesh(tangent=(1, 0, 0), normal_width=1000)

    def test_reject_bad_normals_and_shadow_dimensions(self):
        self.mesh(invalid=True)
        self.probe_failure("seq-unit")
        self.mesh(width=1079)
        self.probe_failure("seq-unit")


if __name__ == "__main__":
    unittest.main()
