import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from filter_portrait import infer
from filter_portrait_head import (HEAD_BYTES, HEAD_FILE, PortraitHead,
                                  expose_features, load_head)
from filter_scene_worker import SceneSegmenter


class PortraitHeadTests(unittest.TestCase):
    def test_default_filter_profiles_do_not_request_effect_parameters(self):
        with patch('filter_scene_worker.load_head', return_value=None) as reader, \
                patch('filter_scene_worker.load_session') as load:
            for kind, short in [('sky', 320), ('portrait', 360), ('portrait', 192)]:
                SceneSegmenter(kind=kind, path='pack', short=short)
                reader.assert_not_called()
                self.assertFalse(load.call_args.kwargs['with_features'])
            SceneSegmenter(kind='portrait', path='pack', short=128)
            reader.assert_called_once_with(path='pack')
            self.assertFalse(load.call_args.kwargs['with_features'])
            reader.return_value = Mock()
            SceneSegmenter(kind='portrait', path='pack', short=128)
            self.assertTrue(load.call_args.kwargs['with_features'])

    def test_large_effect_uses_one_classification_with_optional_features(self):
        with patch('filter_scene_worker.load_head', return_value=None) as reader, \
                patch('filter_scene_worker.load_session') as load:
            for features in (False, True):
                reader.return_value = Mock() if features else None
                worker = SceneSegmenter(kind='portrait-effect', path='pack', short=360)
                load.assert_called_with(kind='portrait', path='pack', with_features=features)
                self.assertEqual(worker.portrait.short, 360)
                self.assertTrue(worker.portrait.single_pass)
            for short in (128, 192, 320):
                with self.assertRaises(ValueError):
                    SceneSegmenter(kind='portrait-effect', path='pack', short=short)
            for short in (128, 192, 360):
                ordinary = SceneSegmenter(kind='portrait', path='pack', short=short)
                self.assertEqual(ordinary.portrait.single_pass, short == 128)

    def test_absent_optional_file_and_rejection_of_broken_or_linked_heads(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            self.assertIsNone(load_head(path=root))
            head = root / HEAD_FILE
            for length in [0, HEAD_BYTES - 1, HEAD_BYTES, HEAD_BYTES + 1]:
                head.write_bytes(bytes(length))
                with self.assertRaises(ValueError):
                    load_head(path=root)
            head.unlink()
            head.symlink_to(root / 'missing')
            with self.assertRaises(ValueError):
                load_head(path=root)

    def test_feature_graph_rejects_unexpected_model(self):
        for model in [b'', bytes(830131)]:
            with self.assertRaises(ValueError):
                expose_features(model=model)

    def test_hysteresis_and_aspect_gate(self):
        parameters = np.zeros(258, dtype=np.float32)
        parameters[128] = 1
        head = PortraitHead(parameters=parameters)

        def accepts(score, shape=(28, 16)):
            features = np.zeros((1, 128, *shape), dtype=np.float32)
            features[0, 0] = np.log(score / (1 - score)) * 64
            return head.accept(features=features)

        self.assertFalse(accepts(.94))
        self.assertTrue(accepts(.96))
        self.assertTrue(accepts(.81))
        self.assertFalse(accepts(.79))
        self.assertFalse(accepts(.90))
        self.assertTrue(accepts(.99, (16, 28)))
        self.assertTrue(accepts(.1, (16, 28)))
        self.assertTrue(accepts(.1, (22, 16)))
        with self.assertRaises(ValueError):
            head.accept(features=np.zeros((1, 2, 16, 28)))

    def test_rejection_clears_probabilities_before_tracking(self):
        logits = np.zeros((1, 2, 224, 128), dtype=np.float32)
        logits[0, 1] = 100
        session = Mock()
        session.run.return_value = [logits, np.zeros((1, 128, 28, 16), np.float32)]
        args = dict(bgr=np.zeros((224, 128, 3), np.uint8), session=session, bounds=None)
        self.assertGreater(infer(**args).min(), .9)
        self.assertEqual(session.run.call_args.args[0], ['up3'])
        head = PortraitHead(parameters=np.zeros(258, np.float32))
        self.assertEqual(infer(**args, head=head).max(), 0)
        self.assertEqual(session.run.call_args.args[0], ['up3', 'block19_concat'])


if __name__ == '__main__':
    unittest.main()
