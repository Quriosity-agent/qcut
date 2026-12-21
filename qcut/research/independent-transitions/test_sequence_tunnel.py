"""Generated tunnel plates isolate clock, alpha and displacement behavior."""

import unittest
from unittest.mock import patch

from test_ae_media import A, B, MediaFixture, np


@unittest.skipIf(np is None, "Requires NumPy and Pillow")
class TunnelTests(MediaFixture):
    def setup_tunnel(self, width=540):
        self.recipe = dict(id="seq-unit", mode="tunnel", frames=32, resourceId="123",
                           packageHash="a" * 32)

        def textures(stream, package, timing, *, line, write_texture, sequence_frames):
            line(stream, *timing)
            mask = np.zeros((1080, 1080, 4), dtype=np.uint8)
            mask[:, :, 3] = 255
            mask[:540, :, 0] = 255
            clear = mask.copy()
            clear[:, :, 0] = 0
            write_texture(stream, (mask if frame == 16 else clear for frame in range(32)))
            for w in (540, width):
                write_texture(stream, [np.full((540, w, 4), 128, dtype=np.uint8)])
            return True

        with patch("import_broadcast.write_broadcast", textures):
            self.build()

    def test_transition_window_and_vertical_mask_origin(self):
        self.setup_tunnel()
        frames = self.render("seq-unit", n=41, width=32, height=48)
        pixels = np.fromfile(self.root / "seq-unit.rgba", np.uint8).reshape(41, 48, 32, 4)
        np.testing.assert_allclose(frames[19], A, atol=1)
        self.assertGreater(pixels[21, 4, 10, 2], 90)
        self.assertLess(pixels[21, 43, 10, 2], 5)
        self.assertGreater(pixels[22, 43, 10, 2], 90)
        np.testing.assert_allclose(frames[-2], B, atol=1)
        self.assertTrue((pixels[..., 3] == 255).all())

    def test_tiny_frame(self):
        self.setup_tunnel()
        self.assertEqual(self.render("seq-unit", n=5, width=1, height=1)[1], A)

    def test_invalid_second_displacement_field(self):
        self.setup_tunnel(539)
        self.probe_failure("seq-unit")
