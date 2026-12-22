"""Core ML execution of the pinned, fully convolutional v5.1 skin graph."""
import numpy as np
import onnx
import onnxruntime as ort
from onnx import TensorProto, helper, numpy_helper


PROVIDER = "CoreMLExecutionProvider"


def _expand_upsample(*, inputs, output, kernel, groups):
    """Replace stride-two depthwise ConvTranspose and its one-pixel crop."""
    if (kernel.shape != (groups, 1, 4, 4) or kernel.dtype != np.float32
            or len(inputs) not in (2, 3)):
        raise ValueError("unexpected skin upsample kernel")
    data, weight, *bias = inputs
    scale = output + "_scale"
    zero = output + "_zero"
    planes = output + "_planes"
    expanded = output + "_expanded"
    # DCR places the original channels at even rows and columns. The reversed
    # kernel sees two leading zeros and one trailing zero on each axis.
    nodes = [
        helper.make_node("Mul", [data, scale], [zero]),
        helper.make_node("Concat", [data, zero, zero, zero], [planes], axis=1),
        helper.make_node("DepthToSpace", [planes], [expanded], blocksize=2, mode="DCR"),
        helper.make_node("Conv", [expanded, weight, *bias], [output],
                         kernel_shape=[4, 4], group=groups, pads=[2, 2, 1, 1]),
    ]
    tensors = [
        numpy_helper.from_array(kernel[:, :, ::-1, ::-1].copy(), weight),
        numpy_helper.from_array(np.zeros(1, np.float32), scale),
    ]
    return nodes, tensors


def _symmetric_conv(*, node, attrs, producer):
    pad = producer.get(node.input[0])
    kernel = attrs["kernel_shape"]
    if (pad is None or pad.op_type != "Pad" or attrs["pads"] != [0] * 4
            or attrs["dilations"] != [1, 1] or kernel not in ([1, 1], [3, 3], [5, 5])):
        raise ValueError("unexpected skin convolution padding")
    # Every Pad in this hash-pinned graph is symmetric zero padding.
    attrs["pads"] = [kernel[0] // 2] * 4
    return helper.make_node("Conv", [pad.input[0], *node.input[1:]],
                            list(node.output), name=node.name, **attrs)


def _coreml_graph(*, source, width, height):
    if (min(width, height) != 128 or max(width, height) > 256 or max(width, height) % 16
            or [port.name for port in source.graph.input] != ["data"]
            or [port.name for port in source.graph.output] != ["prob"]):
        raise ValueError("invalid skin graph boundary")
    producer = {name: node for node in source.graph.node for name in node.output}
    crops = {node.input[0]: node.output[0] for node in source.graph.node if node.op_type == "Slice"}
    tensors = {value.name: value for value in source.graph.initializer}
    nodes = []
    upsample_count = 0
    for node in source.graph.node:
        kind = node.op_type
        if kind in ("Relu", "Add", "Sigmoid"):
            nodes.append(node)
            continue
        if kind not in ("Concat", "Conv", "ConvTranspose"):
            continue
        attrs = {a.name: helper.get_attribute_value(a) for a in node.attribute}
        if kind == "Concat":
            if attrs["axis"] == 1:
                nodes.append(node)
            continue
        if kind == "Conv":
            nodes.append(_symmetric_conv(node=node, attrs=attrs, producer=producer))
            continue
        cropped = crops.get(crops.get(node.output[0]))
        if (not cropped or attrs["strides"] != [2, 2] or attrs["dilations"] != [1, 1]
                or attrs["pads"] != [0] * 4 or attrs["kernel_shape"] != [4, 4]):
            raise ValueError("unexpected skin upsample layout")
        upsample_count += 1
        extra, replacements = _expand_upsample(
            inputs=node.input, output=cropped, groups=attrs["group"],
            kernel=numpy_helper.to_array(tensors[node.input[1]]))
        nodes.extend(extra)
        tensors.update({value.name: value for value in replacements})
    if upsample_count != 4:
        raise ValueError("expected four skin upsample stages")
    graph = helper.make_graph(
        nodes, "skin",
        [helper.make_tensor_value_info("data", TensorProto.FLOAT, [1, 3, height, width])],
        [helper.make_tensor_value_info("prob", TensorProto.FLOAT, [1, 1, height, width])],
        initializer=list(tensors.values()))
    model = helper.make_model(graph, opset_imports=source.opset_import, ir_version=source.ir_version)
    onnx.checker.check_model(model)
    return model


def coreml_session(*, source, width, height):
    if PROVIDER not in ort.get_available_providers():
        raise RuntimeError("Core ML skin inference unavailable")
    model = _coreml_graph(source=source, width=width, height=height)
    options = ort.SessionOptions()
    options.intra_op_num_threads = options.inter_op_num_threads = 1
    options.graph_optimization_level = ort.GraphOptimizationLevel.ORT_DISABLE_ALL
    options.add_session_config_entry("session.disable_cpu_ep_fallback", "1")
    config = {"ModelFormat": "NeuralNetwork", "MLComputeUnits": "CPUAndNeuralEngine",
              "RequireStaticInputShapes": "1"}
    session = ort.InferenceSession(model.SerializeToString(), sess_options=options,
                                   providers=[(PROVIDER, config)])
    session.disable_fallback()
    if session.get_providers()[:1] != [PROVIDER]:
        raise RuntimeError("Core ML skin session silently changed providers")
    return session
