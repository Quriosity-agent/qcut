"""Sampling phase for side-by-side alpha and color in 4:2:0 plates."""

import unittest

try:
    import numpy as np
except ImportError:
    np = None


@unittest.skipIf(np is None, "Requires NumPy")
class VideoPhaseTests(unittest.TestCase):
    def test_horizontal_luma_ramp_is_sampled_across_both_halves(self):
        from ae_video import _decoder

        data = bytes([16, 64, 128, 235] * 4 + [128] * 8)
        legacy = _decoder(8, 2, True)(data)
        full = _decoder(8, 2, "full-width")(data)
        self.assertEqual(legacy[0, :, 3].tolist(), [0, 35, 84, 146])
        # Full-width opacity uses red. V=128 adds 0.798 after chroma centering.
        self.assertEqual(full[0, :, 3].tolist(), [1, 46, 108, 201])
        self.assertEqual(full[0, :, 0].tolist(), [144, 18, 71, 139])

    def test_chroma_shares_luma_phase_in_its_own_texels(self):
        from ae_video import _decoder

        data = bytes([128] * 16 + [20, 62, 149, 173, 184, 151, 112, 82])
        pixels = _decoder(8, 2, "full-width")(data)
        self.assertEqual(pixels[0, :, 2].tolist(), [31, 97, 163, 189])
        # Left-plane V taps fall at 0, 1/16, 7/16 and 13/16 between 184 and 151.
        self.assertEqual(pixels[1, :, 3].tolist(), [221, 217, 197, 178])
        neutral_u = bytes([128] * 20) + data[20:]
        neutral = _decoder(8, 2, "full-width")(neutral_u)
        np.testing.assert_array_equal(neutral[:, :, 3], pixels[:, :, 3])
        self.assertFalse(np.array_equal(neutral[:, :, 2], pixels[:, :, 2]))

    def test_texture_index_distinguishes_phase_and_rejects_invalid_modes(self):
        from import_ae_media import collect_textures

        layers = [dict(asset="movie.mp4", packed=mode) for mode in (True, "full-width")]
        self.assertEqual(collect_textures(layers), [("movie.mp4", True), ("movie.mp4", "full-width")])
        for asset, mode in (("photo.png", "full-width"), ("movie.mp4", "bad"), ("movie.mp4", 1)):
            with self.subTest(asset=asset, mode=mode), self.assertRaises(ValueError):
                collect_textures([dict(asset=asset, packed=mode)])
