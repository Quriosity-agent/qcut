"""Quantized v5.0 inference operators. Parameters and activations are caller-owned."""
import numpy as np


def _activation(*, value):
    if (not isinstance(value, np.ndarray) or value.ndim != 3 or value.shape[-1] != 16
            or value.dtype != np.int8 or not value.size):
        raise ValueError("expected a nonempty H x W x 16 signed-byte activation")


def classify(*, activation, kernel, bias):
    """Map a Q4 16-channel feature plane to signed Q3 logits."""
    _activation(value=activation)
    if not isinstance(kernel, np.ndarray) or kernel.shape != (16,) or kernel.dtype != np.int8:
        raise ValueError("expected a signed-byte 1x1 kernel with 16 channels")
    if not isinstance(bias, (int, np.integer)) or isinstance(bias, bool) or not -(1 << 31) <= int(bias) < (1 << 31):
        raise ValueError("expected an integer accumulator bias")
    # Widen before reducing to avoid NumPy byte wraparound.
    accumulator = activation.astype(np.int64) @ kernel.astype(np.int64) + int(bias)
    shifted = (accumulator + 64) // 128
    return np.clip(shifted, -128, 127).astype(np.int8)


def add_skip(*, up3, skip):
    """Combine the Q4 decoder and Q5 first-block residual before the classifier."""
    _activation(value=up3)
    _activation(value=skip)
    if up3.shape != skip.shape:
        raise ValueError("matching feature dimensions required")
    residual = 2 * up3.astype(np.int16) + skip.astype(np.int16)
    return np.clip((residual + 1) // 2, 0, 127).astype(np.int8)
