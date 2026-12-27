"""Two-channel video portrait segmentation with aspect-preserving upsampling."""

import cv2
import numpy as np

from filter_skin_worker import blit_size


def dynamic_graph(*, data):
    import onnx
    from onnx import helper, numpy_helper

    model = onnx.load_from_string(data)
    graph = model.graph
    for info in (graph.input[0], graph.output[0]):
        for axis, label in zip(info.type.tensor_type.shape.dim[2:], ("h", "w")):
            axis.dim_param = label

    # The exporter unrolled four padded half-pixel interpolations into
    # square ScatterND indices. Preserve zero-valued taps just beyond each edge.
    for name, values in (("zoom", np.array([1, 1, 2, 2], np.float32)),
                         ("start", [2, 2]), ("end", [-2, -2]), ("axes", [2, 3])):
        graph.initializer.append(numpy_helper.from_array(np.asarray(values), name=name))
    nodes, padded, count = [], None, 0
    for node in graph.node:
        if padded is None:
            nodes.append(node)
            if node.op_type == "Pad":
                padded = node.output[0]
            continue
        if node.op_type == "ScatterND" and node.name == f"/ScatterND_{4 * count + 3}":
            resized = f"{padded}_resized"
            nodes.append(helper.make_node("Resize", [padded, "", "zoom"], [resized],
                                          mode="linear", coordinate_transformation_mode="half_pixel"))
            nodes.append(helper.make_node("Slice", [resized, "start", "end", "axes"], [node.output[0]]))
            padded = None
            count += 1
    if count != 4 or padded is not None:
        raise ValueError("unexpected video segmentation graph")
    del graph.node[:]
    graph.node.extend(nodes)
    del graph.value_info[:]
    return model.SerializeToString()


def mask_size(*, width, height):
    small, large = sorted((width, height))
    if small < 1 or large > 4096:
        raise ValueError("invalid video input dimensions")
    long = 16 * ((36 * large + small) // (2 * small))
    if long > 1536:
        raise ValueError("unsupported video matte aspect ratio")
    return (long, 288) if width > height else (288, long)


def matte_bytes(*, probability):
    # The cutout uses soft opacity. The strip follows the last nonzero byte,
    # so thresholding after blur changes the silhouette even on dark pixels.
    boosted = probability * 1.05
    kernel = np.array([[1, 2, 1], [2, 3, 2], [1, 2, 1]], np.float32) / 15
    coverage = cv2.filter2D((boosted > .05).astype(np.float32), -1, kernel)
    return np.uint8(np.clip(boosted * coverage * 255, 0, 255))


class VideoMatte:
    def __init__(self, *, session):
        self.session = session

    def frame(self, *, rgba):
        height, width = rgba.shape[:2]
        target = mask_size(width=width, height=height)
        blit = blit_size(width=width, height=height, short=360)
        # The accelerated four-channel resize rounds differently on macOS.
        bgr = cv2.cvtColor(rgba, cv2.COLOR_RGBA2BGR)
        if blit != (width, height):
            bgr = cv2.resize(bgr, blit)
        if target != blit:
            bgr = cv2.resize(bgr, target)
        bgr = bgr.astype(np.float32) / 128 - 1
        channels = np.ascontiguousarray(bgr.transpose(2, 0, 1)[None])
        output = self.session.run(None, {"data": channels})[0]
        if output.shape != (1, 2, target[1], target[0]) or not np.isfinite(output).all():
            raise ValueError("invalid video portrait segmentation output")
        return matte_bytes(probability=output[0, 1])
