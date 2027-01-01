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

    def test_wave_displacement_preserves_both_sides_of_a_green_half_step(self):
        from ae_video import _decoder

        cases = [(118, 116, 132, 124, 118, 119), (112, 106, 122, 133, 106, 105)]
        for left, right, u, v, normal, displaced in cases:
            with self.subTest(u=u, v=v):
                data = bytes([16, 16, left, right, 16, 16, 16, 16] * 2 + [u] * 4 + [v] * 4)
                plain = _decoder(8, 2, False)(data)
                wave = _decoder(8, 2, False, wave_map=True)(data)
                self.assertEqual(plain[0, 3, 1], normal)
                self.assertEqual(wave[0, 3, 1], displaced)
                np.testing.assert_array_equal(wave[:, :, [0, 2, 3]], plain[:, :, [0, 2, 3]])
                for mode in (True, "full-width"):
                    np.testing.assert_array_equal(
                        _decoder(8, 2, mode, wave_map=True)(data), _decoder(8, 2, mode)(data)
                    )

    def test_padded_wave_luma_resolves_the_two_triangle_origins(self):
        from ae_video import _decoder

        # 1080 active columns on a 1088-byte pitch. Near a half-step, the
        # same white stripe samples differently on either side of the diagonal.
        width = 1080
        luma = np.full((width, width), 16, dtype=np.uint8)
        columns = [318, 356, 491, 588, 626]
        luma[:, columns] = 235
        data = luma.tobytes() + bytes([128]) * (width * width // 2)
        ordinary = _decoder(width, width, False)(data)
        wave = _decoder(width, width, False, wave_map=True)(data)
        boundary = width - 1 - np.array(columns)
        self.assertEqual(ordinary[0, columns, 1].tolist(), [180, 170, 138, 116, 106])
        self.assertEqual(wave[boundary - 1, columns, 1].tolist(), [179, 170, 139, 115, 107])
        self.assertEqual(wave[boundary, columns, 1].tolist(), [180, 171, 139, 116, 107])
        self.assertTrue(np.all(wave[:, :, 3] == 255))

    def test_aligned_wave_luma_preserves_non_square_texture_phase(self):
        from ae_video import _wave_luma_axes

        width = 960
        (left, _, weight), _, columns = _wave_luma_axes(width, 540)
        centers = np.arange(width) + .5
        expected = np.rint(np.maximum(0, centers - .5 - centers / width) * 256) / 256
        np.testing.assert_array_equal(left + weight, expected)
        self.assertEqual(columns.size, 0)

    def test_soft_matte_resolves_luma_and_chroma_half_steps(self):
        from ae_video import _decoder

        width, height = 256, 4
        y = np.full((height, width), 112, np.uint8)
        u = np.full((height // 2, width // 2), 128, np.uint8)
        y[:, 1::2] = 205
        v = u.tobytes()
        decode = _decoder(width, height, False, soft_key=True)
        luma = decode(y.tobytes() + u.tobytes() + v)
        self.assertEqual(luma[0, 1:7:2, 0].tolist(), [220, 220, 219])

        y.fill(112)
        u[:, 1::2] = 192
        data = y.tobytes() + u.tobytes() + v
        self.assertEqual(decode(data)[0, 1:7:2, 2].tolist(), [145, 211, 143])
        for packed in (True, "full-width"):
            np.testing.assert_array_equal(
                _decoder(width, height, packed, soft_key=True)(data),
                _decoder(width, height, packed)(data),
            )

    def test_displacement_chroma_rounds_once_per_coefficient(self):
        from ae_video import _decoder

        neutral = [128] * 4
        red = bytes([243, 214] + [128] * 14 + neutral + [83, 0, 128, 128])
        green = bytes([252, 92] + [128] * 14 + [189, 0, 128, 128] + neutral)
        decode = _decoder(8, 2, False, flow_map=True)
        self.assertEqual(decode(red)[0, 1].tolist(), [158, 255, 238, 255])
        self.assertEqual(decode(green)[0, 1].tolist(), [124, 104, 224, 255])
        matte = _decoder(8, 2, False, soft_key=True)
        for payload in (red, green):
            np.testing.assert_array_equal(matte(payload), decode(payload))
        for packed in (True, "full-width"):
            np.testing.assert_array_equal(
                _decoder(8, 2, packed, flow_map=True)(green), _decoder(8, 2, packed)(green)
            )

    def test_only_the_key_source_uses_matte_sampling(self):
        from import_ae_media import input_assets

        graph = [
            dict(id="bg", op="layers", layers=[dict(asset="background.mp4")]),
            dict(id="plate", op="layers", layers=[dict(asset="flowers.mp4")]),
            dict(id="key", op="soft-key", inputs=["plate"]),
            dict(id="inline", op="soft-key"),
        ]
        self.assertEqual(input_assets(dict(graph=graph), "soft-key", 0), {"flowers.mp4"})

    def test_particle_opacity_shares_matte_decoding_only_on_the_mask_port(self):
        from import_ae_media import matte_assets

        graph = [
            dict(id="plate", op="layers", layers=[dict(asset="main.mp4")]),
            dict(id="dust", op="layers", layers=[dict(asset="dissolve.mp4"), dict(source="A")]),
            dict(id="key", op="layers", layers=[dict(asset="chroma.mp4")]),
            dict(id="sprites", op="dust-disperse", inputs=["plate", "dust"]),
            dict(id="color", op="soft-key", inputs=["key"]),
            dict(id="inline", op="dust-disperse", inputs=["plate"]),
        ]
        self.assertEqual(matte_assets(dict(graph=graph)), {"dissolve.mp4", "chroma.mp4"})
        self.assertEqual(matte_assets(dict(graph=graph[:3])), set())
        self.assertEqual(matte_assets({}), set())

    def test_only_the_third_wave_input_supplies_displacement_video(self):
        from import_ae_media import wave_maps

        graph = [
            dict(id="base", op="layers", layers=[dict(asset="background.mp4")]),
            dict(id="plate", op="layers", layers=[dict(asset="water.mp4"), dict(source="A")]),
            dict(id="warp", op="wave", inputs=["base", "B", "plate"]),
        ]
        self.assertEqual(wave_maps(dict(graph=graph)), {"water.mp4"})
        self.assertEqual(wave_maps(dict(graph=graph[:2])), set())
        self.assertEqual(wave_maps({}), set())
