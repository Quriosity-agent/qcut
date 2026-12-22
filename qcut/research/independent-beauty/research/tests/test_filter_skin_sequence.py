from concurrent.futures import Future
import sys
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import filter_skin_sequence as skin


class FilterSkinSequenceTests(unittest.TestCase):
    def setUp(self):
        self.mock_session = patch.object(skin, "float_session")
        self.session = self.mock_session.start()
        self.addCleanup(self.mock_session.stop)
        self.sequence = skin.FilterSkinSequence()
        self.flow = np.zeros((128, 128, 2), np.float32)
        self.sequence.flow = Mock()
        self.sequence.flow.calc.return_value = self.flow
        self.tensor = np.zeros((1, 128, 128, 3), np.int16)
        self.integer = Mock(return_value=np.full((128, 128), 30, np.uint8))

    def process(self):
        return self.sequence.process(tensor=self.tensor, runtime=Path("unused"), integer=self.integer)

    def test_exact_repeats_preserve_history_and_do_not_promote_backend(self):
        for _ in range(8):
            np.testing.assert_array_equal(self.process(), self.integer.return_value)
        self.integer.assert_called_once()
        self.sequence.flow.calc.assert_not_called()
        self.session.assert_not_called()

    def test_coreml_is_only_selected_on_refresh(self):
        self.sequence = skin.FilterSkinSequence(backend="coreml")
        self.sequence.flow = Mock()
        self.sequence.flow.calc.return_value = self.flow
        self.process()
        self.process()
        self.session.assert_not_called()
        self.tensor[:] = 10
        self.process()
        self.session.assert_called_once_with(runtime=Path("unused"), width=128, height=128, backend="coreml")

    def test_unknown_refresh_backend_is_rejected_immediately(self):
        with self.assertRaisesRegex(ValueError, "backend"):
            skin.FilterSkinSequence(backend="unspecified")

    def test_zero_motion_refresh_uses_changed_fraction_not_contrast(self):
        self.process()
        self.integer.return_value = np.full((128, 128), 244, np.uint8)
        self.tensor.reshape(-1, 3)[:163] = 127
        self.assertTrue((self.process() == 30).all())
        self.session.assert_not_called()
        self.tensor.reshape(-1, 3)[163:327] = 1
        self.assertTrue((self.process() == 244).all())
        self.assertEqual(self.integer.call_count, 2)
        self.session.assert_called_once()

    def test_only_actual_motion_refresh_promotes_the_next_prediction(self):
        self.process()
        self.flow[..., 0] = .05
        self.tensor[:] = 2
        self.process()
        self.integer.assert_called_once()
        self.session.assert_not_called()
        self.flow[..., 0] = 1
        self.tensor[:] = 8
        self.integer.return_value = np.full((128, 128), 50, np.uint8)
        self.assertEqual(self.process()[8, 8], 40)
        self.assertEqual(self.integer.call_count, 2)
        self.session.return_value.run.assert_not_called()
        self.session.return_value.run.return_value = [np.full((1, 1, 128, 128), .5, np.float32)]
        self.tensor[:] = -64
        self.assertEqual(self.process()[8, 8], 83)
        self.assertEqual(self.integer.call_count, 2)
        data = self.session.return_value.run.call_args.args[1]["data"]
        self.assertEqual(data.shape, (1, 3, 128, 128))
        self.assertEqual(data.dtype, np.float32)
        self.assertTrue((data == -.5).all())

    def test_live_bootstrap_completion_waits_for_an_actual_refresh(self):
        pending = Future()
        scope = Mock()
        scope.integer.return_value = self.integer.return_value
        scope.submit.return_value = pending
        session = Mock()
        self.integer = scope.integer
        self.sequence = skin.FilterSkinSequence(backend="coreml", executor=scope)
        self.sequence.flow = Mock()
        self.sequence.flow.calc.return_value = self.flow

        def complete(futures, *, timeout):
            self.assertEqual(futures, (pending,))
            self.assertAlmostEqual(timeout, .95)
            pending.set_result(session)
            return {pending}, set()

        with patch.object(skin, "wait", side_effect=complete) as wait:
            self.process()
            self.assertEqual([step[0] for step in scope.mock_calls], ["integer", "submit"])
            self.process()
            self.flow[..., 0] = .05
            self.tensor[:] = 5
            self.process()
            self.assertIsNone(self.sequence.session)
            self.assertEqual(self.integer.call_count, 1)
            self.flow[..., 0] = 1
            self.tensor[:] = 20
            self.process()
            self.assertEqual(self.integer.call_count, 2)
            self.assertIs(self.sequence.session, session)
            session.run.assert_not_called()
            wait.assert_called_once()

    def test_live_bootstrap_failure_surfaces_before_first_response(self):
        pending = Future()
        self.sequence = skin.FilterSkinSequence(
            backend="coreml", executor=Mock(submit=Mock(return_value=pending)))

        def fail(futures, *, timeout):
            pending.set_exception(RuntimeError("Core ML bootstrap failed"))
            return {pending}, set()

        with patch.object(skin, "wait", side_effect=fail), self.assertRaisesRegex(RuntimeError, "bootstrap failed"):
            self.process()

    def test_cold_start_latches_only_after_a_real_prediction(self):
        pending = Future()
        executor = Mock()
        executor.submit.return_value = pending
        self.sequence = skin.FilterSkinSequence(backend="coreml", executor=executor)
        self.sequence.flow = Mock()
        self.sequence.flow.calc.return_value = self.flow
        with patch.object(skin, "wait", return_value=(set(), {pending})) as wait:
            self.process()
            self.tensor[:] = 5
            self.process()
            wait.assert_called_once()
        session = Mock()
        session.run.return_value = [np.full((1, 1, 128, 128), .5, np.float32)]
        pending.set_result(session)
        self.process()
        self.assertIsNone(self.sequence.session)
        self.tensor[:] = 10
        self.process()
        self.assertIs(self.sequence.session, session)
        session.run.assert_not_called()
        self.tensor[:] = 20
        self.process()
        session.run.assert_called_once()
        self.assertEqual(self.integer.call_count, 3)
        executor.submit.assert_called_once()

    def test_early_readiness_uses_integer_for_initial_prediction(self):
        ready = Mock(return_value=True)
        self.sequence = skin.FilterSkinSequence(backend="coreml", ready=ready)
        self.process()
        self.process()
        self.integer.assert_called_once()
        ready.assert_called_once()
        self.session.return_value.run.assert_not_called()
        self.assertIs(self.sequence.session, self.session.return_value)

    def test_resize_does_not_latch_an_old_load(self):
        old, new = Future(), Future()
        self.sequence = skin.FilterSkinSequence(executor=Mock(submit=Mock(side_effect=[old, new])))
        self.process()
        old.set_result(Mock())
        self.tensor = np.zeros((1, 128, 224, 3), np.int16)
        self.integer.return_value = np.zeros((128, 224), np.uint8)
        self.process()
        self.assertIsNone(self.sequence.session)
        self.assertIs(self.sequence.loading, new)

    def test_loader_failure_and_invalid_scheduling_are_not_silenced(self):
        failed = Future()
        failed.set_exception(RuntimeError("load failure"))
        executor = Mock(submit=Mock(return_value=failed))
        self.sequence = skin.FilterSkinSequence(executor=executor)
        with self.assertRaisesRegex(RuntimeError, "load failure"):
            self.process()
        with self.assertRaisesRegex(ValueError, "replay"):
            skin.FilterSkinSequence(executor=executor, ready=Mock())

    def test_local_motion_weights_saturate_and_truncate(self):
        fresh = np.full((1, 4), 255, np.uint8)
        warped = np.zeros_like(fresh)
        flow = np.zeros((1, 4, 2), np.float32)
        flow[0, :, 1] = [0, .5, 1, 3]
        np.testing.assert_array_equal(skin.combine_masks(fresh=fresh, warped=warped, displacement=flow),
                                      [[25, 39, 127, 127]])

    def test_float_output_must_match_the_current_canvas(self):
        session = Mock()
        session.run.return_value = [np.ones((1, 128, 128, 1), np.float32)]
        with self.assertRaisesRegex(ValueError, "shape mismatch"):
            skin.float_mask(tensor=self.tensor, session=session)
        session.run.return_value = [np.full((1, 1, 128, 128), np.inf, np.float32)]
        with self.assertRaisesRegex(ValueError, "finite"):
            skin.float_mask(tensor=self.tensor, session=session)


class FilterFlowTests(unittest.TestCase):
    def test_every_row_of_each_portrait_and_landscape_profile_is_preserved(self):
        for long in range(128, 257, 16):
            for width, height in {(128, long), (long, 128)}:
                with self.subTest(width=width, height=height):
                    gray = np.indices((height, width))[0].astype(np.uint8)
                    previous = np.flipud(gray).copy()
                    flow = Mock()
                    flow.calc.side_effect = lambda first, second, _: np.stack((first, second), axis=-1).astype(np.float32)
                    result = skin.filter_flow(flow=flow, gray=gray, previous=previous)
                    np.testing.assert_array_equal(result[..., 0], gray)
                    np.testing.assert_array_equal(result[..., 1], previous)
                    if width == 128 and height >= 192:
                        for request in flow.calc.call_args_list:
                            self.assertLess(request.args[0].shape[0], 181)
                            self.assertEqual(request.args[0][0, 0] % 32, 0)
                    else:
                        flow.calc.assert_called_once()


class FilterSkinModelTests(unittest.TestCase):
    def test_float_source_identity_is_checked_before_creating_a_view(self):
        with patch.object(Path, "read_bytes", return_value=b"changed"), \
                patch.object(skin, "cpu_session") as create:
            with self.assertRaisesRegex(ValueError, "identity"):
                skin.float_session(runtime=Path("unused"), width=224, height=128)
        create.assert_not_called()

    def test_invalid_shape_cannot_reuse_another_profile(self):
        for width, height in [(127, 128), (128, 225), (160, 192), (128, 272)]:
            with self.subTest(width=width, height=height), self.assertRaisesRegex(ValueError, "dimensions"):
                skin.float_session(runtime=Path("unused"), width=width, height=height)


if __name__ == "__main__":
    unittest.main()
