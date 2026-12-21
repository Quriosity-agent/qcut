"""Synthetic local geometry and grading inputs, independent of installed media."""

import struct
import unittest

from test_ae_media import A, B, MediaFixture, np


@unittest.skipIf(np is None, "Requires NumPy")
class PanelGradeTests(MediaFixture):
    def setUp(self):
        super().setUp()
        self.recipe.pop("layers")
        self.recipe.pop("base")
        self.recipe["seconds"] = 2

    def panels(self):
        self.recipe["graph"] = [dict(id="panel", op="vat-panels", blend=0,
                                     minBounds=[0, 0, 0], maxBounds=[4, 0, 0])]
        magic = b"%SerializedFormat%@\n"
        images, models = self.resource / "images", self.resource / "models"
        images.mkdir()
        models.mkdir()
        vertices = np.zeros((16, 14), "<f4")
        vertices[:, 12] = (np.arange(16) + .5) / 16
        for j in range(4):
            quad = vertices[j*4:(j+1)*4]
            quad[:, 10:12] = [[0, 0], [1, 0], [1, 1], [0, 1]]
            quad[:, :2] = quad[:, 10:12] * 4 - 2
            quad[:, 2] = -.25 * j
            quad[:, 5] = -1 if j % 2 else 1
        model = magic.ljust(1277, b"\0") + struct.pack("<2I", 24, 224) + vertices.tobytes()
        (models / "Collection.fbx.model").write_bytes(model)
        xyz = np.zeros((180, 16, 3), "<f2")
        xyz[90:, :4, 0] = 1
        atlas = images / "Collection_vat.exr.texture"
        atlas.write_bytes(magic + b"floattexture" + struct.pack("<4I", xyz.nbytes, 16, 180, 1)
                          + xyz.tobytes())
        return atlas

    def test_nearest_panel_and_first_visible_reverse_face(self):
        from import_ae_media import is_asset_free
        self.panels()
        self.assertFalse(is_asset_free(self.recipe))
        self.build()
        for width, height in ((31, 16), (16, 31)):
            self.assertEqual(self.render(width=width, height=height, n=5), [A, A, B, B, B])

    def test_bad_atlas_and_bad_displacement_bounds(self):
        atlas = self.panels()
        self.recipe["graph"][0]["maxBounds"] = [-1, 0, 0]
        with self.assertRaises(ValueError):
            self.build()
        self.recipe["graph"][0]["maxBounds"] = [4, 0, 0]
        atlas.write_bytes(atlas.read_bytes()[:-1])
        with self.assertRaisesRegex(ValueError, "atlas dimensions"):
            self.build()
        self.assertFalse((self.root / "ae-unit.qcae").exists())

    def test_color_cube_and_row_displacement_preserve_flat_areas(self):
        from import_ae_media import is_asset_free
        self.recipe["graph"] = [
            dict(id="warp", op="row-turbulence", pitch=.43, octaves=5.06, quality=.25,
                 amount=.15, evolution=[[0, 0], [2, 1443]]),
            dict(id="grade", op="light-grade", inputs=["warp"], amount=.5),
        ]
        self.assertFalse(is_asset_free(self.recipe))
        from PIL import Image
        folder = self.resource.parent / "effects/LumiLightSensation/image"
        folder.mkdir(parents=True)
        cube = folder / "lightSensation_max.png"
        Image.new("RGB", (289, 17), (20, 60, 120)).save(cube)
        self.build()
        self.assertEqual(self.render(width=1, height=3, n=5)[2], (100, 40, 60, 255))
        Image.new("RGB", (288, 17)).save(cube)
        with self.assertRaisesRegex(ValueError, "17 color slices"):
            self.build(replace=True)
        self.recipe["graph"][0]["pitch"] = 0
        with self.assertRaises(ValueError):
            self.build(replace=True)

    def test_panel_symlink_and_nonfinite_data_rejected(self):
        atlas = self.panels()
        outside = self.root / "external.texture"
        atlas.rename(outside)
        atlas.symlink_to(outside)
        with self.assertRaisesRegex(ValueError, "resource path"):
            self.build()
        atlas.unlink()
        atlas.write_bytes(outside.read_bytes()[:-2] + struct.pack("<e", float("nan")))
        with self.assertRaisesRegex(ValueError, "Non-finite"):
            self.build()

    def test_native_host_rejects_invalid_panel_record(self):
        self.panels()
        pack = self.build()
        data = pack.read_bytes()
        start = data.index(b"180 4\n") + len(b"180 4\n")
        position = data.index(b"-2.0", start)
        pack.write_bytes(data[:position] + b"-nan" + data[position+4:])
        self.probe_failure("ae-unit")

    def test_offscreen_zoom_checks_controls_and_preserves_flat_color(self):
        zoom = dict(id="zoom", op="zoom-blur", amount=-1.25, centerY=-.61)
        self.recipe["graph"] = [zoom]
        self.build()
        self.assertEqual(self.render(width=25, height=17, n=5)[2], A)
        for field, value in (("amount", -1.26), ("centerY", 2.01)):
            self.recipe["graph"] = [{**zoom, field: value}]
            with self.assertRaises(ValueError):
                self.build(replace=True)

    def test_cube_path_outside_effect_folder_rejected(self):
        from PIL import Image
        self.recipe["graph"] = [dict(id="grade", op="light-grade", amount=-.5)]
        outside = self.root / "external.png"
        Image.new("RGB", (289, 17), (255, 0, 0)).save(outside)
        folder = self.resource.parent / "effects/LumiLightSensation/image"
        folder.mkdir(parents=True)
        (folder / "lightSensation_min.png").symlink_to(outside)
        with self.assertRaisesRegex(ValueError, "grade path"):
            self.build()
