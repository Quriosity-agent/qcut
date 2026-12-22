#!/bin/sh
set -eu
cd "$(dirname "$0")"
uv venv .venv --python 3.12 -q
# Optical flow is validated on OpenCV 4.12, which requires NumPy < 2.3 on Python 3.12.
uv pip install --python .venv/bin/python -q onnxruntime==1.22.1 onnx==1.19.0 numpy==2.2.6 pillow==12.2.0 opencv-python-headless==4.12.0.88
uv pip check --python .venv/bin/python
.venv/bin/python -c "import onnxruntime, onnx, numpy, PIL, cv2; print('research env ok:', onnxruntime.__version__, onnx.__version__, numpy.__version__, PIL.__version__, cv2.__version__)"
