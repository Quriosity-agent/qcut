"""Perspective shutter, a shared deformation seam and Color Burn."""

import unittest

from test_ae_media import A, B, MediaFixture, np


def shutter(**options):
    path = [[0, 1, .2, .2, .8, .8, .5, .5, .5, .5, .5, .5, .5, .5]]
    return dict(id="card", op="shutter-card", inputs=["B"], path=path, **options)


def stack():
    return [
        [0, 0], [1/3, 0], [0, 1/6], [0, .5], [0, 1/3], [1/3, .5],
        [0, 2/3], [0, 1], [0, 5/6], [1/3, 1],
        [1, 0], [1, 1/6], [2/3, 0], [1, .5], [1, 1/3], [1, 2/3],
        [2/3, .5], [1, 1], [1, 5/6], [2/3, 1],
    ]


@unittest.skipIf(np is None, "Requires NumPy and Pillow")
class ShutterCardTests(MediaFixture):
    def setUp(self):
        super().setUp()
        self.recipe.pop("base")
        self.recipe.pop("layers")

    def frames(self, graph, width=51, height=31):
        self.recipe["graph"] = graph
        self.build(replace=True)
        self.render(width=width, height=height, n=5)
        return np.fromfile(self.root / "ae-unit.rgba", np.uint8).reshape(5, height, width, 4)

    def test_seam_is_continuous_at_full_and_reduced_resolution(self):
        graph = [shutter(intensity=1, dither=1, quality=.4, samples=7),
                 dict(id="warp", op="bezier-stack", inputs=["card"], points=stack())]
        for w, h in [(1, 1), (1, 27), (17, 1), (51, 31), (40, 64)]:
            with self.subTest(size=(w, h)):
                self.assertTrue(np.all(self.frames(graph, w, h)[1:-1] == B))

    def test_legacy_shutter_trim_only_retimes_the_original_graph(self):
        graph = [dict(id="step0", op="negative", inputs=["A"])]
        for i in range(1, 8):
            graph.append(dict(id=f"step{i}", op="negative", inputs=[f"step{i-1}"]))
        graph[-1]["start"] = .466665
        name = "ae-pop-card"
        version = "4ba1f59ec0e81436180cf8b061e26ab6"

        def midpoint(digest, trim):
            self.recipe.update(id=name, packageHash=digest, graph=graph, seconds=.933333, trim=trim)
            self.build(replace=True)
            return self.render(preset=name, n=16)[8]

        expected = midpoint(version, .00001)
        self.assertEqual(midpoint(version, 0), expected)
        self.assertNotEqual(midpoint("a" * 32, 0), expected)
        self.assertNotEqual(midpoint(version, .000001), expected)

    def test_rounded_edges_before_projection(self):
        frames = self.frames([shutter(radius=.1, yaw=[[.25, 0, "hold"], [.5, 180]])])
        self.assertTrue(np.all(frames[1:-1, 15, 25] == B))
        self.assertTrue(np.all(frames[1:-1, 0, 0] == 0))

    def test_motion_samples_mix_a_moving_boundary(self):
        scale = [[0, .25], [1, .75]]
        still = self.frames([shutter(scale=scale, fps=5)])[2, :, :, 3]
        blur = self.frames([shutter(scale=scale, fps=5, intensity=1)])[2, :, :, 3]
        self.assertTrue(np.all((still == 0) | (still == 255)))
        self.assertTrue(np.any((blur > 0) & (blur < 255)))
        self.assertTrue(np.all(blur >= still))

    def test_color_burn_uses_straight_channels_and_handles_zero(self):
        graph = [
            dict(id="color", op="fill", inputs=["A"], color=[128, 255, 0]),
            dict(id="burn", op="blend", inputs=["A", "color"], mode="color-burn"),
        ]
        expected = round(255 * (1 - (255 - A[0]) / 128))
        self.assertEqual(tuple(self.frames(graph)[2, 0, 0]), (expected, A[1], 0, 255))

    def test_invalid_shutter_and_mesh_parameters(self):
        for node in [shutter(samples=1), shutter(samples=2.5), shutter(fps=0), shutter(dither=2),
                     shutter(quality=0), shutter(scale=0), shutter(fov=180),
                     dict(id="warp", op="bezier-stack", inputs=["A"], points=stack()[:-1])]:
            with self.subTest(node=node), self.assertRaises(ValueError):
                self.recipe["graph"] = [node]
                self.build(replace=True)
