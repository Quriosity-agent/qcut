"""CPU video model selection, integrity and execution-profile isolation."""
import os
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import body_video_models as models
from body_smart_sequence import BodySmartSequence


class VideoModels(unittest.TestCase):
    def setUp(self):
        directory = TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.pack = Path(directory.name)
        self.legacy = Mock()
        environment = patch.dict(os.environ, {}, clear=True)
        environment.start()
        self.addCleanup(environment.stop)

    def load(self):
        return models.video_networks(runtime='original', load_networks=self.legacy)

    def test_default_and_explicit_backend_keep_existing_loader(self):
        self.assertIs(self.load(), self.legacy.return_value)
        self.legacy.assert_called_once_with(runtime='original')
        os.environ['QCUT_BODY_VIDEO_SKELETON_ROOT'] = str(self.pack)
        for backend in ('numpy', 'onnx-exact', 'invalid'):
            os.environ['QCUT_BODY_SKELETON_BACKEND'] = backend
            self.assertIs(self.load(), self.legacy.return_value)

    def test_managed_loader_verifies_all_graphs_before_creating_session(self):
        os.environ['QCUT_BODY_VIDEO_SKELETON_ROOT'] = str(self.pack)
        (self.pack / 'portable_models.py').write_text('raise AssertionError("untrusted code")')
        with self.assertRaisesRegex(ValueError, 'portable body ONNX missing'):
            self.load()
        self.legacy.assert_not_called()

    def test_managed_loader_rejects_altered_app_code_or_manifest(self):
        os.environ['QCUT_BODY_VIDEO_SKELETON_ROOT'] = str(self.pack)
        for name in models.PHOTO_DIGESTS:
            with self.subTest(name=name), patch.dict(models.PHOTO_DIGESTS, {name: '0' * 64}), \
                    patch.object(models.runpy, 'run_path') as start:
                with self.assertRaisesRegex(ValueError, 'loader integrity failed'):
                    self.load()
                start.assert_not_called()

    def test_rejects_link_and_nonabsolute_directory(self):
        link = self.pack / 'alias'
        link.symlink_to(self.pack, target_is_directory=True)
        for root in ('', 'relative', str(link), str(self.pack / 'absent')):
            os.environ['QCUT_BODY_VIDEO_SKELETON_ROOT'] = root
            with self.assertRaisesRegex(ValueError, 'absolute model directory'):
                self.load()
        self.legacy.assert_not_called()

    def test_coreml_execution_never_opens_the_managed_pack(self):
        os.environ['QCUT_BODY_VIDEO_SKELETON_ROOT'] = 'invalid'
        session = BodySmartSequence(runtime=self.pack)
        session._execution = Mock()
        with patch('body_smart_sequence.BodyVideoFaceSequence'), \
                patch('body_composition.native_video.NativeVideoBody'):
            session._initialize()
        self.assertIs(session.skeleton, session._execution.create_skeleton.return_value)


if __name__ == '__main__':
    unittest.main()
