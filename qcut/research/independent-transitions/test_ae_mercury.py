"""Native dissolve timing, fixed emitter seeds and refraction on generated inputs."""

import unittest
import subprocess

from test_ae_media import A, B, MediaFixture, np

PRESET = "mercury-dissolve"


class MercuryTests(MediaFixture):
    def test_per_frame_tension_and_particle_coverage(self):
        for w, h, n, samples in [
            (160, 90, 41, {5: (179.611, 20, .434), 13: (151.237, 20.145, 32.421),
                           21: (43.882, 23.962, 162.658), 23: (7.47, 26.808, 211.408)}),
            (180, 320, 31, {9: (163.781, 20.083, 18.28), 12: (102.326, 21.427, 90.901),
                            15: (27.291, 22.29, 178.105), 26: (1.031, 21.566, 204.84)}),
        ]:
            self.render(PRESET, n=n, width=w, height=h)
            data = (self.root / f"{PRESET}.rgba").read_bytes()
            stride = w * h * 4
            self.assertEqual(data[:stride * 3], bytes(A) * (w * h * 3))
            for i, rgb in samples.items():
                with self.subTest(size=(w, h), frame=i):
                    frame = data[i * stride:(i + 1) * stride]
                    for channel, expected in enumerate(rgb):
                        self.assertAlmostEqual(sum(frame[channel::4]) / (w * h), expected,
                                               delta=.12)

    @unittest.skipIf(np is None, "Requires NumPy for the repeatable noise inputs")
    def test_noisy_refraction_and_premultiplied_alpha(self):
        for w, h, n, channels, midpoint, corner in [
            (129, 135, 23, 3, (132, 94, 156, 255), (101, 122, 127, 255)),
            (128, 96, 41, 4, (87, 205, 249, 255), (226, 255, 189, 255)),
        ]:
            def noise(seed):
                image = np.full((h, w, 4), 255, np.uint8)
                image[:, :, :channels] = np.random.default_rng(seed).integers(
                    0, 256, size=(h, w, channels), dtype=np.uint8
                )
                return image.tobytes()

            left, right, out = (self.root / name for name in ("a", "b", f"noise-{n}.rgba"))
            left.write_bytes(noise(100) * (n // 2))
            right.write_bytes(noise(101) * (n - n // 2))
            subprocess.run([
                self.binary, "--preset", PRESET, "--frames", str(n),
                "--width", str(w), "--height", str(h), "--input-a", left,
                "--input-b", right, "--output", out,
            ], check=True, env=self.env, timeout=20)
            image = np.fromfile(out, np.uint8).reshape(n, h, w, 4)[n // 2]
            np.testing.assert_allclose(image[h // 2, w // 2], midpoint, atol=2)
            np.testing.assert_allclose(image[h // 4, w // 4], corner, atol=2)

    def test_single_pixel_endpoints(self):
        frames = self.render(PRESET, n=41, width=1, height=1)
        self.assertEqual(frames[:3], [A] * 3)
        self.assertEqual(frames[-1], B)


if __name__ == "__main__":
    unittest.main()
