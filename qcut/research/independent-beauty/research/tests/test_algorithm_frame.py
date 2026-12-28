import sys
import unittest
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from algorithm_frame import flow_luma, axis, resize_bgr_q7, resize_rgba, resize_via_blit


class AlgorithmFrameTest(unittest.TestCase):
    def test_packed_gathers_match_staged_full_precision_reference(self):
        rng = np.random.default_rng(37)
        source = rng.integers(0, 256, (1920, 1080, 4), np.uint8)
        source[..., 3] = 255
        source.flags.writeable = False
        for frame, size in [(source, (128, 227)), (source, (192, 341)),
                            (source[:227, :128].copy(), (128, 224)),
                            (source[:30, :23, ::-1], (36, 45)),
                            (source[::-11, ::-8], (127, 223)),
                            (source[:40, :1], (1, 53))]:
            for coordinate in ("half-pixel", "asymmetric", "align-corners"):
                for rounding in ("floor", "even"):
                    with self.subTest(shape=frame.shape, size=size,
                                      coordinate=coordinate, rounding=rounding):
                        options = dict(coordinate=coordinate, weight_rounding=rounding)
                        x0, x1, u, v = axis(source=frame.shape[1], target=size[0],
                                            bits=11, **options)
                        y0, y1, w, z = axis(source=frame.shape[0], target=size[1],
                                            bits=11, **options)

                        def row_product(indices, weights):
                            left = frame[indices[:, None], x0] * u[:, None]
                            right = frame[indices[:, None], x1] * v[:, None]
                            return (((left + right) >> 4) * weights[:, None, None]) >> 16

                        expected = (row_product(y0, w) + row_product(y1, z) + 2) >> 2
                        actual = resize_rgba(frame=frame, size=size, **options)
                        self.assertEqual(actual.dtype, np.uint8)
                        np.testing.assert_array_equal(actual, expected)

    def test_flow_luma_truncates_ignores_alpha_and_uses_the_same_rgb_order(self):
        values = np.array([[[255, 0, 0, 0], [0, 255, 0, 128], [0, 0, 255, 255], [255, 255, 255, 254]]], np.uint8)
        for image in (values, values[:, :, :3]):
            np.testing.assert_array_equal(flow_luma(image=image), [[76, 149, 28, 255]])
        for invalid in (values[..., 0], values[..., :2], values.astype(np.float32)):
            with self.assertRaises(ValueError):
                flow_luma(image=invalid)

    def test_fused_blit_preserves_byte_rounding_across_both_stages(self):
        rng = np.random.default_rng(9)
        for shape, blit, size in [
            ((1920, 1080), (720, 1280), (128, 224)),
            ((480, 640), (640, 480), (224, 160)),
            ((320, 240), (192, 256), (192, 256)),
            ((40, 32), (63, 61), (16, 15)),
            ((75, 101), (51, 63), (26, 16)),
            ((65, 79), (62, 63), (13, 15)),
            ((1, 7), (9, 5), (2, 1)),
        ]:
            src = rng.integers(0, 256, (*shape, 4), np.uint8)
            for frame in (src, src[::-1, ::-1]):
                with self.subTest(shape=shape, blit=blit, size=size, strides=frame.strides):
                    expected = resize_rgba(frame=resize_rgba(frame=frame, size=blit), size=size)
                    result = resize_via_blit(frame=frame, blit=blit, size=size)
                    np.testing.assert_array_equal(result, expected)
                    self.assertFalse(np.shares_memory(result, frame))

    def test_seven_bit_bgr_sampler_truncates_both_stages_and_gathers_tall_images(self):
        rng = np.random.default_rng(37)
        for h, w in ((1, 1), (23, 16), (480, 640), (900, 128), (128, 480)):
            source = rng.integers(0, 256, (h, w, 4), np.uint8)[:, :, 2::-1]
            args = dict(bits=7, weight_rounding="even", coordinate="half-pixel")
            x0, x1, a, b = axis(source=w, target=17, **args)
            y0, y1, c, d = axis(source=h, target=19, **args)
            first = (source[:, x0] * a[:, None] + source[:, x1] * b[:, None]) // 128
            expected = (first[y0] * c[:, None, None] + first[y1] * d[:, None, None]) // 128
            actual = resize_bgr_q7(bgr=source, size=(17, 19))
            np.testing.assert_array_equal(actual, expected)
            self.assertEqual(actual.dtype, np.uint8)
        for size in ((True, 3), (1, 257), (2,), (0, 2), [1, 2]):
            with self.assertRaises(ValueError):
                resize_bgr_q7(bgr=source, size=size)
        with self.assertRaises(ValueError):
            resize_bgr_q7(bgr=source.astype(float), size=(4, 2))

    def test_odd_stride_matches_staged_q11(self):
        rng = np.random.default_rng(181)
        for height, width, dy, dx in [(1920, 1080, 3, 3), (640, 480, 1, 1),
                                       (75, 91, 3, 7), (1, 55, 1, 5), (65, 1, 5, 1)]:
            size = width // dx, height // dy
            source = rng.integers(0, 256, (height, width, 4), dtype=np.uint8)
            source.flags.writeable = False
            with self.subTest(size=size):
                actual = resize_rgba(frame=source, size=size)
                # At integer sample centers both weight rounding policies must match.
                staged = resize_rgba(frame=source, size=size, weight_rounding="floor")
                np.testing.assert_array_equal(actual, staged)
                self.assertTrue(actual.flags.c_contiguous and actual.flags.writeable)
                self.assertFalse(np.shares_memory(actual, source))

    def test_sliced_transposed_and_negative_strides(self):
        data = np.arange(45 * 42 * 4, dtype=np.uint8).reshape(45, 42, 4)
        for source in (data[::-1, ::2], data[:, ::-1], data.transpose(1, 0, 2), data[:, :, ::-1]):
            size = source.shape[1] // 3, source.shape[0] // 3
            actual = resize_rgba(frame=source, size=size)
            np.testing.assert_array_equal(actual, source[1::3, 1::3])
            self.assertTrue(actual.flags.c_contiguous)
            self.assertFalse(np.shares_memory(actual, source))

    def test_other_geometries_still_interpolate(self):
        data = np.arange(4 * 4 * 4, dtype=np.uint8).reshape(4, 4, 4)
        np.testing.assert_array_equal(resize_rgba(frame=data, size=(2, 2))[..., 0],
                                      [[10, 18], [42, 50]])
        np.testing.assert_array_equal(resize_rgba(frame=data, size=(3, 2))[..., 0],
                                      [[9, 14, 19], [41, 46, 51]])
        rgb = data[:3, :3]
        for coordinate, expected in [("half-pixel", rgb[1, 1]), ("asymmetric", rgb[0, 0])]:
            actual = resize_rgba(frame=rgb, size=(1, 1), coordinate=coordinate)
            np.testing.assert_array_equal(actual[0, 0], expected)

    def test_invalid_input_rejected_before_fast_path(self):
        with self.assertRaises(ValueError):
            resize_rgba(frame=np.zeros((5, 5, 4), np.uint16), size=(1, 1))


if __name__ == "__main__":
    unittest.main()
