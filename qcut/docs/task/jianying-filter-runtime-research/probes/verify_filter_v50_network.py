"""Check the independent network using only the signed BGR inputs as feed data."""
import argparse
import hashlib
import json
from pathlib import Path
import sys

import numpy as np

from verify_filter_v50 import TAIL, record_type, verify_capture

CHECKPOINTS = [row[0] for row in TAIL]
PROBABILITY_LIMIT = 1e-6


def observe_model(*, root, dtype):
    sys.path.insert(0, str(Path(__file__).resolve().parents[4] / "research/independent-beauty/research"))
    import onnx
    from filter_skin_worker import V50_BYTES, V50_MODELS
    from independent_session_cache import cpu_session

    height, width, _ = dtype["prob"].shape
    path = root / f"v50-{width}x{height}.onnx"
    if path.is_symlink() or not path.is_file() or path.stat().st_size != V50_BYTES:
        raise ValueError("expected a local v5.0 profile")
    data = path.read_bytes()
    digest = hashlib.sha256(data).hexdigest()
    if digest != V50_MODELS.get((width, height)):
        raise ValueError("v5.0 model identity mismatch")
    model = onnx.load_model_from_string(data)
    # Keep the original nodes intact. Only expose intermediate outputs in memory.
    for name in CHECKPOINTS[:-1]:
        model.graph.output.append(onnx.helper.make_tensor_value_info(
            name, onnx.TensorProto.INT64, [1, *dtype[name].shape]))
    onnx.checker.check_model(model, full_check=True)
    session = cpu_session(data=model.SerializeToString(), optimize=False)
    if session.get_providers() != ["CPUExecutionProvider"]:
        raise ValueError("expected isolated CPU inference")
    return session, digest


def check_prediction(*, record, predicted):
    for name, output in zip(CHECKPOINTS, predicted, strict=True):
        ref = record[name]
        if output.shape != (1, *ref.shape):
            raise ValueError(f"unexpected {name} shape")
        if name != "prob" and not np.array_equal(output[0], ref):
            raise ValueError(f"{name} values differ")
    probability = predicted[-1][0]
    reference = record["prob"]
    if (probability.dtype != np.float32 or not np.isfinite(probability).all()
            or probability.min() < 0 or probability.max() > 1):
        raise ValueError("invalid network probability")
    peak = float(np.max(np.abs(probability - reference)))
    if peak > PROBABILITY_LIMIT:
        raise ValueError("probability delta exceeds tolerance")
    if not np.array_equal((probability * 255).astype(np.uint8), (reference * 255).astype(np.uint8)):
        raise ValueError("independent alpha differs")
    return peak


def verify_network(*, folder, root, refreshes, inputs=None):
    control = verify_capture(folder=folder, refreshes=refreshes)
    dtype = record_type(metadata=json.loads((folder / "metadata.json").read_bytes()))
    height, width, _ = dtype["prob"].shape
    session, digest = observe_model(root=root, dtype=dtype)
    peak = 0.0
    source = folder if inputs is None else inputs
    input_hash = hashlib.sha256()
    with (folder / "activations.bin").open("rb") as reference:
        for index in range(refreshes):
            path = source / f"bytenn-{index}.bin"
            if path.stat().st_size != 3 * height * width:
                raise ValueError(f"wrong input size at refresh {index}")
            payload = path.read_bytes()
            input_hash.update(payload)
            tensor = np.frombuffer(payload, np.int8).reshape(1, height, width, 3)
            predicted = session.run(CHECKPOINTS, {"data": tensor.astype(np.int64)})
            record = np.frombuffer(reference.read(dtype.itemsize), dtype=dtype, count=1)[0]
            peak = max(peak, check_prediction(record=record, predicted=predicted))
    return dict(boundary="signed-bgr-to-byte-alpha", independentNetwork=True,
                refreshes=refreshes, modelSha256=digest, inputsSha256=input_hash.hexdigest(),
                matchedIntegers=CHECKPOINTS[:-1], alphaBytes=refreshes * width * height,
                maxProbabilityDelta=peak, control=control)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--folder", required=True, type=Path)
    parser.add_argument("--root", required=True, type=Path)
    parser.add_argument("--inputs", type=Path, help="Separate signed BGR capture for an earlier session")
    parser.add_argument("--refreshes", required=True, type=int)
    print(json.dumps(verify_network(**vars(parser.parse_args())), indent=2))
