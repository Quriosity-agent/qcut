"""Extract a local, data-only pose calibration for the face-effect worker."""
import argparse
import sys
import hashlib
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "independent-beauty" / "research"))
from effect_face_camera import CALIBRATION, load_geometry


def export(*, source: Path, output: Path):
    # Read only the two immutable face-follow tables from the pinned arm64 slice.
    with source.open("rb") as stream:
        stream.seek(120_592_196)
        order = stream.read(68 * 4)
        stream.seek(120_594_076)
        neutral = stream.read(106 * 3 * 4)
    if (hashlib.sha256(order).hexdigest() != "c0c71e3db5a0374c7fb4e2cdbe5482b8414674febc09705ce416257acc460d49"
            or hashlib.sha256(neutral).hexdigest() != "68a6716ef729e48865c11d644fb829341f12006caeaf63dd2ea4761854733cf1"):
        raise ValueError("unsupported face-follow calibration source")
    indices = np.frombuffer(order, "<i4")[17:]
    xyz = np.frombuffer(neutral, "<f4").reshape(106, 3)[indices]
    output.mkdir(parents=True, exist_ok=True)
    with (output / CALIBRATION).open("xb") as dest:
        np.savez(dest, indices=indices, xyz=xyz)
    load_geometry(root=output)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    export(source=args.source, output=args.output)
