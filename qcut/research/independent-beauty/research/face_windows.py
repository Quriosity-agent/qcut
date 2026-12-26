"""Fold the verified face graph's integer window products into bounded convolutions."""
from collections import defaultdict
from math import isqrt

import numpy as np


def _groups(*, graph):
    result = defaultdict(list)
    for node in graph.node:
        path = node.name.split('/')
        if len(path) > 2 and path[-2].startswith("convolutions."):
            result[path[-2]].append(node)
    return result


def _kernel(*, nodes, arrays):
    weights = [arrays[name] for n in nodes if n.op_type in ("Mul", "MatMul") for name in n.input if name in arrays]
    bias, = [arrays[name].reshape(-1) for n in nodes if n.op_type == "Add" for name in n.input if name in arrays]
    side = isqrt(len(weights))
    depth = weights[0].ndim == 1
    channels = 1 if depth else weights[0].shape[0]
    dense = np.stack(weights).reshape(side, side, channels, len(bias)).transpose(3, 2, 0, 1)
    return dense, bias, len(bias) if depth else 1


def _window(*, nodes, constants):
    pad = next((n for n in nodes if n.op_type == 'Pad'), None)
    slices = [n for n in nodes if n.op_type == 'Slice' and constants[n.input[-1]].item() > 0]
    if pad is None:
        # The detector shares a strided view or a padded input with a preceding branch.
        source = slices[0] if slices else next(n for n in nodes if n.op_type == 'MatMul')
        p = 0
    else:
        source = pad
        pads = next(constants[n.input[0]] for n in nodes if n.op_type == 'Concat')
        p = int(pads[-1])
        if pads.tolist() != [0, 0, p, p, p, p]:
            raise ValueError("unsupported face convolution padding")
    steps = [int(constants[n.input[-1]].item()) for n in slices[:2]] or [1, 1]
    return source.input[0], steps, [p] * 4


def _lower(*, nodes, arrays, constants, prefix, limit, planes):
    from onnx import TensorProto as T, helper, numpy_helper
    ops, params = [], []

    def add(op, *args, output=None, **attrs):
        value = output or f"{prefix}_{len(ops)}"
        inputs = []
        for arg in args:
            if not isinstance(arg, str):
                key = f"{prefix}_c{len(params)}"
                params.append(numpy_helper.from_array(np.asarray(arg, np.float32), name=key))
                arg = key
            inputs.append(arg)
        ops.append(helper.make_node(op, inputs, [value], **attrs))
        return value

    x, strides, padding = _window(nodes=nodes, constants=constants)
    w, bias, groups = _kernel(nodes=nodes, arrays=arrays)
    div = int(next(constants[n.input[1]] for n in reversed(nodes) if n.op_type == "Div"))
    clips = [n for n in nodes if n.op_type == "Clip"]
    maximum = int(constants[clips[-1].input[2]])
    minimum = int(constants[clips[0].input[1]])
    if len(strides) != 2 or not all(step in (1, 2, 4) for step in strides):
        raise ValueError("unsupported face window stride")
    if div <= 1 or div & (div - 1):
        raise ValueError("non-binary face quantizer")
    # Preserve each original integer window if its worst sum or rounding offset can lose a bit.
    bound = np.abs(w).sum(axis=(1, 2, 3)) * limit + np.abs(bias)
    if np.max(bound) + div // 2 >= 2 ** 24:
        return None
    if x in planes:
        x = planes[x]
    else:
        x = add("Transpose", add("Cast", x, to=T.FLOAT), perm=[0, 3, 1, 2])
    x = add("Conv", x, w, bias, group=groups, strides=strides, pads=padding)
    x = add("Floor", add("Add", add("Mul", x, 1.0 / div), 0.5))
    x = add("Clip", x, minimum, maximum)
    planes[nodes[-1].output[0]] = x
    x = add("Transpose", x, perm=[0, 2, 3, 1])
    add("Cast", x, to=T.INT64, output=nodes[-1].output[0])
    return ops, params


def fold_face_windows(*, data, size):
    # Called only after the detector or alignment loader checks the source fingerprint.
    if size not in (None, 120, 160):
        raise ValueError("unsupported face graph dimensions")
    limit = 2047 if size == 120 else 128
    count = 72 if size is None else 55
    import onnx
    from onnx import numpy_helper
    model = onnx.load_model_from_string(data)
    graph = model.graph
    layers = _groups(graph=graph)
    if len(layers) != count:
        raise ValueError("unexpected face graph")
    constants = {n.output[0]: numpy_helper.to_array(n.attribute[0].t) for seq in layers.values()
                 for n in seq if n.op_type == 'Constant'}
    arrays = {p.name: numpy_helper.to_array(p) for p in graph.initializer}
    replacements, planes = {}, {}
    for name, nodes in layers.items():
        result = _lower(nodes=nodes, arrays=arrays, constants=constants, prefix=name, limit=limit, planes=planes)
        if result:
            ops, params = result
            graph.initializer.extend(params)
            replacements[nodes[-1].output[0]] = ops
    live = {out.name for out in graph.output}
    keep = []
    for node in reversed(graph.node):
        for item in reversed(replacements.get(node.output[0], [node])):
            if live.isdisjoint(item.output):
                continue
            keep.append(item)
            live.update(item.input)
    params = [p for p in graph.initializer if p.name in live]
    graph.ClearField("initializer")
    graph.initializer.extend(params)
    graph.ClearField("node")
    graph.node.extend(reversed(keep))
    return model.SerializeToString(deterministic=True)
