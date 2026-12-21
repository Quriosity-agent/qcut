"""Compile named precompositions into bounded, seekable image operations."""

import math
import re


# Positions and crop in source fractions, angles in degrees, corner widths in reference pixels.
WINDOW = {
    "cx": (.5, -16, 16), "cy": (.5, -16, 16),
    "width": (1, 0, 32), "height": (1, 0, 32),
    "degrees": (0, -36000, 36000), "radius": (0, 0, 256),
    "feather": (0, 0, 256), "opacity": (1, 0, 1),
    "left": (0, 0, 1), "top": (0, 0, 1), "right": (1, 0, 1), "bottom": (1, 0, 1),
}
COMMON = {"id", "op", "inputs", "start", "stop", "origin", "rate"}
IMAGE_SEQUENCE_FIELDS = {"source", "asset", "clock", "fps", "offset", "span", "loop"}
BLUR_FIELDS = {"amount", "strength", "quality", "dither"}
FIELDS = {
    "dust-disperse": {"amount"},
    "print-grain": {"amount"},
    "print-dots": {"frequency", "angle", "softness", "inverse", "quality"},
    "graded-tone": {"amount"},
    "harmonic-shake": {"amount"},
    "chroma-lens": {"amount"},
    "animated-glow": {"amount", "radius"},
    "aperture": {"radius", "convergence"},
    "water-offset": {"depth"},
    "orbit": {"panels", "tilt", "distance", "fov", "depth", "pitch", "yaw", "ring"},
    "gamma-blur-xy": {"amount"},
    "uniform-bulge": {"height"},
    "legacy-gaussian": {"amount"},
    "edge-bow": {"bend", "reverse"},
    "glint": {"amount"},
    "time-prism": {"layers"},
    "sequence-glint": {"amount", "layers"},
    "arch": {"bend", "blur"},
    "bulge": {"height", "radius"},
    "sweep-blur": {"amount", "degrees", "quality"},
    "shutter-card": {"dither", "fps", "fov", "samples", "path", "scale", "pitch", "yaw", "roll",
                     "intensity", "quality", "radius"},
    "bezier-patch": {"points"},
    "bezier-stack": {"points"},
    "bridge-backing": set(),
    "dilate-alpha": {"radius"},
    "soft-glow": {"low", "high", "radius"},
    "analog-signal": {"hueNoise", "amount", "strength", "dispersion", "quality", "sharpen"},
    "signal-filter": {"amount"},
    "channel-glow": {"amount", "threshold"},
    "light-grade": {"amount", "contrast", "pivot", "opacity"},
    "row-turbulence": {"pitch", "quality", "octaves", "amount", "evolution"},
    "vat-curtain": set(),
    "vat-panels": {"minBounds", "maxBounds", "blend"},
    "premultiply": set(),
    "fading-zoom": {"amount", "decay"},
    "halo-glow": {"amount", "threshold", "width", "exposure"},
    "split-slide": {"travelA", "scaleA", "travelB", "scaleB"},
    "moving-lens": {"fov", "path"},
    "moving-zoom": {"amount", "path"},
    "ring-prism": {"scale", "amount"},
    "ring-wave": {"amount", "layers"},
    "stretch-shutter": {"x", "y", "scaleX", "scaleY", "lag", "center", "aperture", "minSamples", "maxSamples"},
    "pan-shutter": {"x", "y", "scale", "lag", "center", "aperture", "samples"},
    "fold-sheet": {"useAlpha", "path", "radius", "degrees", "side", "material", "color", "bounds", "blur", "quality"},
    "sheet-bulge": {"bend"},
    "page-peel": {"path", "radius"},
    "arc-shutter": {"path", "degrees", "samples", "aperture", "center", "lag"},
    "fixed-slide": {"position", "previous", "center", "aperture", "samples", "vertical"},
    "stepped-blur": {"amount", "step", "vertical"},
    "instant-photo": set(),
    "comic-sheet": set(),
    "trail-over": set(),
    "straight-mix": set(),
    "straight-add": {"opacity"},
    "clip-exposure": {"amount"},
    "spin-prism": {"amount"},
    "radial-prism": {"amount"},
    "fixed-radial-prism": {"amount"},
    "rgb-offset": {"dx", "dy"},
    "luma-cut": {"black"},
    "unsharp": {"strength", "radius", "quality"},
    "radiance": {"radius", "exposure", "low", "high", "erode"},
    "tilt-shutter": {"scale", "previousScale", "pitch", "previousPitch", "placement", "fov", "aperture", "center", "samples"},
    "adaptive-bokeh": {"amount", "quality", "region", "light", "dark"},
    "circle-bokeh": {"amount", "quality", "region", "light", "dark"},
    "channel-shake": {"amplitude", "frequency", "redScale"},
    "converging-lens": {"convergence", "radius"},
    "pincushion-lens": {"fov"},
    "barrel-lens": {"fov"},
    "fill": {"color", "useAlpha"},
    "fisheye": {"amount"},
    "inflate": {"amount"},
    "photo-plane": {"fov", "roll", "scale", "spin", "turn", "zoom"},
    "drop-shadow": {"radius", "angle", "distance", "opacity"},
    "gaussian-blur": BLUR_FIELDS,
    "directional-blur": BLUR_FIELDS | {"vertical"},
    "axis-blur": BLUR_FIELDS | {"vertical"},
    "caustics": {"height", "smooth", "light", "refract", "quality", "lamp", "distant", "caustic"},
    "exposure": {"amount"},
    "adjustment-exposure": {"amount"},
    "linear-wipe": {"progress", "wideProgress", "rotation", "feather"},
    "circle-wipe": {"progress", "wideProgress", "feather"},
    "layers": {"base", "layers"},
    "window": {"pose", "inner", "mirror", "anchor", "path", "bridgeAtStop", "parentScale", "parentPath", "parentAnchor", "localPadding", "halfOpen"},
    "pin-left": {"top", "bottom"},
    "blend": {"mode", "matte", "opacity"},
    "displace": {"dx", "dy"},
    "tone": set(),
    "negative": set(),
    "flip-x": set(),
    "flicker": {"seed", "amplitude", "frequency"},
    "turbulence": {"amount", "evolution", "pitch", "quality", "mirror", "complexity", "pinEdges"},
    "vignette": {"tint", "midpoint", "rounding", "feather", "amount"},
    "soft-key": {"lower", "upper", "edge", "intensity"},
    "chroma-key": {"color", "threshold", "smoothness", "keyOnPlane"},
    "neutral-key": {"white", "smoothness"},
    "brightness": {"amount"},
    "saturation": {"amount"},
    "centered-zoom": {"amount", "centerY"},
    "zoom-blur": {"amount", "centerY"},
    "shutter-x": {"position", "previous", "center", "aperture", "samples"},
    "spectral-glow": {"amount", "threshold", "resolution", "radius"},
    "sway": {"degrees", "path", "lag", "weight"},
    "center-wave": {"amount", "wavelength", "frequency", "phase"},
    "shadow-highlights": {"opacity", "shadows", "highlights"},
    "wide-channel-glow": {"amount", "threshold"},
    "gamma-blur": {"amount"},
    "glow": {"quality", "exposure", "threshold", "radius"},
    "wave": {"mode"},
}
UNARY_OPS = {
    "print-grain", "print-dots",
    "graded-tone", "harmonic-shake", "chroma-lens", "animated-glow",
    "aperture",
    "gamma-blur-xy", "uniform-bulge",
    "legacy-gaussian", "edge-bow",
    "arch", "bulge",
    "sheet-bulge", "sweep-blur", "bezier-patch", "bezier-stack", "shutter-card",
    "analog-signal", "bridge-backing", "dilate-alpha", "soft-glow",
    "row-turbulence", "light-grade", "channel-glow", "signal-filter", "pan-shutter", "premultiply",
    "moving-zoom", "moving-lens", "ring-prism", "ring-wave",
    "fading-zoom", "halo-glow", "stretch-shutter",
    "clip-exposure", "arc-shutter", "fixed-slide", "stepped-blur", "spin-prism", "radial-prism", "fixed-radial-prism", "rgb-offset", "luma-cut", "unsharp",
    "adaptive-bokeh", "adjustment-exposure", "axis-blur", "barrel-lens", "brightness", "channel-shake",
    "chroma-key", "circle-bokeh", "converging-lens", "directional-blur", "drop-shadow",
    "exposure", "fill", "flicker", "fisheye", "flip-x", "gaussian-blur", "glow", "inflate",
    "sway", "center-wave", "spectral-glow",
    "wide-channel-glow", "gamma-blur", "shadow-highlights",
    "negative", "neutral-key", "pincushion-lens", "radiance", "saturation", "shutter-x", "soft-key",
    "centered-zoom", "tilt-shutter", "tone", "turbulence", "vignette", "zoom-blur",
}
CURVES = {
    "linear": (.166666667, .166666667, .833333333, .833333333),
    "ease": (.33333333, 0, .66666667, 1),
    "hold": (0, 0, 1, 1),
}


def number(value, low, high):
    if type(value) not in (int, float) or not low <= value <= high or not math.isfinite(value):
        raise ValueError("Invalid track value or clock")
    return value


def write_track(stream, line, value, bounds, *, angle=False):
    default, low, high = bounds
    if not isinstance(value, list):
        line(stream, 0, number(value, low, high))
        return
    if not 2 <= len(value) <= 32:
        raise ValueError("Expected 2 to 32 keys")
    line(stream, len(value), default)
    previous = -1
    for index, key in enumerate(value):
        if not isinstance(key, list) or len(key) not in (2, 3) or (
                index == len(value) - 1 and len(key) != 2):
            raise ValueError("Invalid key shape")
        time = number(key[0], 0, 60)
        if time <= previous:
            raise ValueError("Key times must increase")
        previous = time
        curve = key[2] if len(key) == 3 else "linear"
        points = CURVES.get(curve) if isinstance(curve, str) else curve
        if not isinstance(points, (list, tuple)) or len(points) != 4:
            raise ValueError("Invalid timing curve")
        controls = [number(p, -1, 2) if angle and i % 2 else number(p, 0, 1)
                    for i, p in enumerate(points)]
        line(stream, time, number(key[1], low, high), int(curve == "hold"), *controls)


def ordered_nodes(recipe):
    nodes = recipe["graph"]
    if not isinstance(nodes, list) or not 1 <= len(nodes) <= 24:
        raise ValueError("Expected 1 to 24 graph operations")
    by_name = {}
    for node in nodes:
        if (not isinstance(node, dict) or not isinstance(node.get("op"), str)
                or node["op"] not in FIELDS):
            raise ValueError("Unknown graph operation")
        name = node.get("id")
        if (not isinstance(name, str) or not re.fullmatch(r"[a-z][a-z0-9-]{0,47}", name)
                or name in by_name or set(node) - COMMON - FIELDS[node["op"]]):
            raise ValueError("Invalid or duplicate graph node")
        group = node.get("layers", [])
        if not isinstance(group, list) or len(group) > 12 or any(not isinstance(v, dict) for v in group):
            raise ValueError("Invalid layer group")
        by_name[name] = node
    if sum(node["op"] == "vat-curtain" for node in nodes) > 1:
        raise ValueError("Only one curtain mesh is supported per composition")
    if sum(node["op"] == "instant-photo" for node in nodes) > 1:
        raise ValueError("Only one photo capture can own the transition clock")
    ids = {"A": 0, "B": 1}
    order = []
    visiting = set()

    def visit(name):
        if not isinstance(name, str):
            raise ValueError("Invalid input reference")
        if name in ids:
            return ids[name]
        if name in visiting or name not in by_name:
            raise ValueError("Cyclic or missing composition input")
        visiting.add(name)
        node = by_name[name]
        masked = node["op"] in ("wave", "glint") or node.get("matte", "none") != "none"
        unary = node["op"] in UNARY_OPS
        ports = node.get("inputs", ["A"] if unary else ["A", "B"])
        if not isinstance(ports, list) or len(ports) != (1 if unary else 3 if masked else 2):
            raise ValueError("Incorrect input count")
        deps = [visit(ref) for ref in ports]
        if unary:
            deps.append(deps[0])
        order.append((node, deps))
        ids[name] = len(order) + 1
        visiting.remove(name)
        return ids[name]

    visit(recipe.get("output", nodes[-1]["id"]))
    if len(order) != len(nodes):
        raise ValueError("Unreachable composition node")
    # Last consumers still need their inputs while writing a distinct output.
    last = {ref: index for index, (_, deps) in enumerate(order, 2) for ref in deps}
    for index in range(2, len(order) + 2):
        if sum(ref < index <= end for ref, end in last.items()) >= 6:
            raise ValueError("Insufficient render graph surfaces")
    return order


def write_path(stream, line, path):
    if not isinstance(path, list) or not 1 <= len(path) <= 31:
        raise ValueError("Invalid motion path")
    previous = None
    line(stream, len(path))
    for segment in path:
        if not isinstance(segment, list) or len(segment) != 14:
            raise ValueError("Invalid path segment")
        start = number(segment[0], 0, 60)
        end = number(segment[1], start, 60)
        if start == end or (previous is not None and start != previous):
            raise ValueError("Expected contiguous path segments")
        previous = end
        line(stream, start, end, *(number(v, 0, 1) for v in segment[2:6]),
             *(number(v, -16, 16) for v in segment[6:]))


def write_placement(stream, line, pose):
    if not isinstance(pose, dict) or set(pose) - {"pivot", "lag", "position", "path"}:
        raise ValueError("Invalid tilt placement")

    def coords(values, count, bound=16):
        if not isinstance(values, list) or len(values) != count:
            raise ValueError("Invalid tilt coordinate count")
        return [number(x, -bound, bound) for x in values]

    moving = "path" in pose
    line(stream, *coords(pose.get("pivot"), 2, 8), number(pose.get("lag", 0), 0, 60), int(moving))
    line(stream, *coords(pose.get("position"), 3))
    if moving:
        path = pose["path"]
        if not isinstance(path, list) or len(path) != 6:
            raise ValueError("Invalid tilt path")
        start, end, ease, first, last, target = path
        if number(start, 0, 60) >= number(end, 0, 60):
            raise ValueError("Invalid tilt interval")
        line(stream, start, end, *(number(v, 0, 1) for v in coords(ease, 4)))
        for point in (first, last, target):
            line(stream, *coords(point, 3))


def write_orbit(stream, line, node):
    panels = node.get("panels")
    if not isinstance(panels, list) or not 1 <= len(panels) <= 32:
        raise ValueError("Expected one to 32 orbit panels")
    line(stream, len(panels), number(node.get("tilt", 0), -360, 360),
         number(node.get("distance"), .01, 16384), number(node.get("fov"), 1, 160))
    write_track(stream, line, node.get("depth", 0), (0, 0, 16384))
    for axis in ("pitch", "yaw", "ring"):
        write_track(stream, line, node.get(axis, 0), WINDOW["degrees"], angle=True)
    fields = {"source", "primary", "center", "size", "crop", "scale", "rotation", "opacity", "hide"}
    for panel in panels:
        if not isinstance(panel, dict) or panel.keys() != fields or panel["source"] not in ("A", "B"):
            raise ValueError("Invalid orbit panel")
        if type(panel["primary"]) is not bool:
            raise ValueError("Invalid orbit projection")
        for key, length in (("center", 3), ("size", 2), ("crop", 6), ("rotation", 4)):
            if not isinstance(panel[key], list) or len(panel[key]) != length:
                raise ValueError("Invalid panel dimensions")
        px, py, x, y, zoom, angle = panel["crop"]
        line(stream, int(panel["source"] == "B"), int(panel["primary"]),
             *(number(v, -16384, 16384) for v in panel["center"]),
             *(number(v, 1, 8192) for v in panel["size"]),
             *(number(v, -16, 16) for v in (px, py, x, y)),
             number(zoom, .01, 100), number(angle, -36000, 36000))
        write_track(stream, line, panel["scale"], (1, .01, 32))
        for axis in panel["rotation"]:
            write_track(stream, line, axis, WINDOW["degrees"], angle=True)
        for field in ("opacity", "hide"):
            write_track(stream, line, panel[field], (0, 0, 1))


def _is_image_sequence(layer):
    return (isinstance(layer, dict) and layer.get("source") == "image"
            and layer.keys() <= IMAGE_SEQUENCE_FIELDS)


def write_graph(stream, recipe, *, line, collect_textures, write_layer, root=None):
    if "layers" in recipe or "base" in recipe:
        raise ValueError("Ambiguous graph and layer recipe")
    order = ordered_nodes(recipe)
    layers = [item for node, _ in order for item in node.get("layers", [])]
    textures = collect_textures(layers, graph=True)
    seconds = number(recipe["seconds"], 0, 60)
    trim = number(recipe.get("trim", 0), 0, 60)
    if trim >= seconds:
        raise ValueError("Invalid composition duration")
    line(stream, seconds, trim, "graph", len(order), len(textures))
    for node, deps in order:
        op = node["op"]
        start = number(node.get("start", 0), 0, 60)
        end = number(node.get("stop", 60), start, 60)
        origin = number(node.get("origin", 0), -60, 60)
        rate = number(node.get("rate", 1), -32, 32)
        token = "smooth-neutral-key" if op == "neutral-key" and "smoothness" in node else op
        if op == "stretch-shutter" and isinstance(node.get("aperture"), list):
            token = "variable-stretch"
        if op == "analog-signal" and "hueNoise" in node:
            token = "hue-signal"
        if op == "turbulence" and ("complexity" in node or "pinEdges" in node):
            token = "fractal-turbulence"
        if op == "zoom-blur" and "centerY" in node:
            token = "offset-zoom"
        if op == "tilt-shutter" and "placement" in node:
            token = "placed-tilt"
        line(stream, token, *deps[:2], deps[2] if len(deps) == 3 else -1, start, end, origin, rate)
        if op == "layers":
            group = node.get("layers", [])
            base = node.get("base", "clear")
            if base not in ("A", "B", "clear", "white", "black"):
                raise ValueError("Invalid layer group")
            line(stream, base, len(group))
            for item in group:
                write_layer(stream, item, textures)
        elif op == "orbit":
            write_orbit(stream, line, node)
        elif op == "gamma-blur-xy":
            write_track(stream, line, node.get("amount", 0), (0, 0, 64))
        elif op == "uniform-bulge":
            write_track(stream, line, node.get("height", 0), (0, 0, 1))
        elif op == "legacy-gaussian":
            write_track(stream, line, node.get("amount", 0), (0, 0, 100))
        elif op == "edge-bow":
            reverse = node.get("reverse", False)
            if type(reverse) is not bool:
                raise ValueError("Invalid bend direction")
            line(stream, int(reverse))
            write_track(stream, line, node.get("bend", 0), (0, -.3, .3), angle=True)
        elif op == "time-prism":
            group = node.get("layers", [])
            if len(group) != 5 or not all(map(_is_image_sequence, group)):
                raise ValueError("Expected a curve atlas, a time map and three color layers")
            for item in group:
                write_layer(stream, item, textures)
        elif op in ("glint", "sequence-glint", "ring-wave"):
            if op != "glint":
                group = node.get("layers", [])
                if len(group) != 1 or not _is_image_sequence(group[0]):
                    raise ValueError("Expected one image sequence for the height map")
                write_layer(stream, group[0], textures)
            write_track(stream, line, node.get("amount", 0), (0, 0, 5), angle=True)
        elif op == "arch":
            write_track(stream, line, node.get("bend", 0), (0, -1, 1))
            write_track(stream, line, node.get("blur", 0), (0, 0, 200))
        elif op == "bulge":
            write_track(stream, line, node.get("height", 0), (0, -1, 1))
            line(stream, number(node.get("radius", .5), .01, 8))
        elif op == "sweep-blur":
            line(stream, number(node.get("quality", .5), 0, 1))
            write_track(stream, line, node.get("amount", 0), (0, 0, 200), angle=True)
            write_track(stream, line, node.get("degrees", 0), WINDOW["degrees"], angle=True)
        elif op == "shutter-card":
            samples = node.get("samples", 14)
            if type(samples) is not int or not 2 <= samples <= 64:
                raise ValueError("Invalid motion samples")
            line(stream, number(node.get("dither", 0), 0, 1), number(node.get("fps", 30), 1, 240),
                 number(node.get("fov", 39.6), 1, 160), samples)
            write_path(stream, line, node.get("path"))
            write_track(stream, line, node.get("scale", 1), (1, .001, 32))
            for axis in ("pitch", "yaw", "roll"):
                write_track(stream, line, node.get(axis, 0), WINDOW["degrees"], angle=True)
            write_track(stream, line, node.get("intensity", 0), (0, -8, 8))
            write_track(stream, line, node.get("quality", 1), (1, .05, 1))
            write_track(stream, line, node.get("radius", 0), (0, 0, 1))
        elif op in ("bezier-patch", "bezier-stack"):
            count = 12 if op == "bezier-patch" else 20
            points = node.get("points")
            if not isinstance(points, list) or len(points) != count:
                raise ValueError(f"Expected {count} patch points")
            for point in points:
                if not isinstance(point, list) or len(point) != 2:
                    raise ValueError("Expected two patch coordinates")
                for coordinate in point:
                    write_track(stream, line, coordinate, (0, -8, 8))
        elif op == "spin-prism":
            write_track(stream, line, node.get("amount", 0), (0, 0, .25))
        elif op in ("radial-prism", "fixed-radial-prism"):
            write_track(stream, line, node.get("amount", 0), (0, 0, 4))
        elif op == "rgb-offset":
            for key in ("dx", "dy"):
                write_track(stream, line, node.get(key, 0), (0, -1, 1))
        elif op == "luma-cut":
            write_track(stream, line, node.get("black", 0), (0, 0, 255))
        elif op == "unsharp":
            line(stream, number(node.get("radius", .2), 0, 1), number(node.get("quality", .2), 0, 1))
            write_track(stream, line, node.get("strength", 0), (0, 0, 1))
        elif op == "radiance":
            low = number(node.get("low", .3), 0, 1)
            high = number(node.get("high", .7), 0, 1)
            if low >= high:
                raise ValueError("Invalid radiance threshold range")
            line(stream, low, high, number(node.get("erode", 1.2), 0, 5))
            write_track(stream, line, node.get("radius", 0), (0, 0, 1000))
            write_track(stream, line, node.get("exposure", 1), (1, 0, 20))
        elif op in ("channel-glow", "wide-channel-glow"):
            write_track(stream, line, node.get("amount", 1), (1, 0, 1))
            write_track(stream, line, node.get("threshold", .5), (.5, 0, 1))
        elif op == "dilate-alpha":
            write_track(stream, line, node.get("radius", 0), (0, 0, 60), angle=True)
        elif op == "soft-glow":
            line(stream, number(node.get("low", .5), 0, .999), number(node.get("radius", 50), 20, 500))
            write_track(stream, line, node.get("high", 1), (1, 0, 1))
        elif op == "analog-signal":
            from import_ae_media import write_signal_cube
            for key, default, limit in (("amount", 0, 1.2), ("strength", 1, 1), ("dispersion", 0, 2),
                                        ("quality", 0, 1), ("sharpen", 0, .1)):
                write_track(stream, line, node.get(key, default), (default, 0, limit))
            if token == "hue-signal":
                write_track(stream, line, node["hueNoise"], (0, 0, 1))
            write_signal_cube(stream, root)
        elif op == "signal-filter":
            from import_ae_media import write_signal_cube
            write_track(stream, line, node.get("amount", 1), (1, 0, 1))
            write_signal_cube(stream, root)
        elif op == "light-grade":
            from import_ae_media import write_light_cube
            amount = number(node.get("amount", 1), -1, 1)
            line(stream, abs(amount), number(node.get("contrast", 1), 0, 2),
                 number(node.get("pivot", .5), .01, .99))
            write_track(stream, line, node.get("opacity", 1), (1, 0, 1))
            write_light_cube(stream, root, amount < 0)
        elif op == "row-turbulence":
            line(stream, number(node.get("pitch", 1), .01, 8), number(node.get("quality", 1), .25, 1),
                 number(node.get("octaves", 1), 1, 10))
            write_track(stream, line, node.get("amount", 0), (0, 0, 1))
            write_track(stream, line, node.get("evolution", 0), (0, -36000, 36000))
        elif op == "vat-curtain":
            from import_ae_curtain import curtain_frames
            from import_ae_media import write_texture
            if root is None or root.name != "resource" or root.parent.name != "AmazingFeature":
                raise ValueError("Invalid curtain resource root")
            write_texture(stream, [curtain_frames(root.parent.parent)])
        elif op == "vat-panels":
            from import_ae_vat import write_panels
            bounds = [node.get(key) for key in ("minBounds", "maxBounds")]
            if any(not isinstance(row, list) or len(row) != 3 for row in bounds):
                raise ValueError("Expected two 3D displacement bounds")
            for a, b in zip(*bounds):
                number(b, number(a, -16, 16), 16)
            write_track(stream, line, node.get("blend", 1), (1, 0, 1))
            write_panels(stream, line, root, bounds)
        elif op == "fading-zoom":
            line(stream, number(node.get("decay", .965), .01, 1))
            write_track(stream, line, node.get("amount", 0), (0, 0, 1), angle=True)
        elif op == "halo-glow":
            line(stream, number(node.get("threshold", .5), 0, .999),
                 number(node.get("width", .1), .001, 1))
            write_track(stream, line, node.get("amount", 0), (0, 0, 1))
            write_track(stream, line, node.get("exposure", 0), (0, 0, 1))
        elif op == "split-slide":
            for side in ("A", "B"):
                write_track(stream, line, node.get("travel" + side), (0, 0, 1))
                write_track(stream, line, node.get("scale" + side, 1), (1, 1, 2))
        elif op in ("moving-lens", "moving-zoom"):
            if op == "moving-lens":
                write_track(stream, line, node.get("fov", 0), (0, 0, 150))
            else:
                write_track(stream, line, node.get("amount", 0), (0, 0, 1))
            write_path(stream, line, node.get("path"))
        elif op == "ring-prism":
            write_track(stream, line, node.get("amount", 0), (0, 0, 1))
            write_track(stream, line, node.get("scale", 1), (1, 1, 2))
        elif op == "stretch-shutter":
            lo, hi = node.get("minSamples", 12), node.get("maxSamples", 18)
            if type(lo) is not int or type(hi) is not int or not 2 <= lo <= hi <= 64:
                raise ValueError("Invalid stretch shutter samples")
            line(stream, number(node.get("lag", 1/30), 0, 1), number(node.get("center", -.25), -1, 1),
                 0 if token == "variable-stretch" else number(node.get("aperture", .5), 0, 1), lo, hi)
            for key in ("x", "y"):
                write_track(stream, line, node.get(key, .5), (.5, -8, 8), angle=True)
            for key in ("scaleX", "scaleY"):
                write_track(stream, line, node.get(key, 1), (1, .01, 16), angle=True)
            if token == "variable-stretch":
                write_track(stream, line, node["aperture"], (0, 0, 1))
        elif op == "pan-shutter":
            count = node.get("samples", 64)
            if type(count) is not int or not 8 <= count <= 64:
                raise ValueError("Invalid pan shutter samples")
            line(stream, number(node.get("lag", 1/30), 0, 1), number(node.get("center", -.25), -1, 1),
                 number(node.get("aperture", 1), 0, 1), count)
            for key in ("x", "y"):
                write_track(stream, line, node.get(key, .5), (.5, -8, 8))
            write_track(stream, line, node.get("scale", 1), (1, .01, 16))
        elif op == "tilt-shutter":
            count = node.get("samples", 24)
            if type(count) is not int or not 2 <= count <= 64:
                raise ValueError("Invalid shutter samples")
            line(stream, number(node.get("fov", 39.6), 1, 170),
                 number(node.get("aperture", .5), 0, 1), number(node.get("center", -.25), -1, 1), count)
            for key in ("scale", "previousScale"):
                write_track(stream, line, node.get(key, 1), (1, .01, 16))
            for key in ("pitch", "previousPitch"):
                write_track(stream, line, node.get(key, 0), (0, -360, 360))
            if "placement" in node:
                write_placement(stream, line, node["placement"])
        elif op in ("circle-bokeh", "adaptive-bokeh"):
            line(stream, number(node.get("quality", 1), 0, 1),
                 number(node.get("region", .5), 0, 1), number(node.get("light", 1), 0, 6),
                 number(node.get("dark", 0), 0, 4))
            write_track(stream, line, node.get("amount", 0), (0, 0, 79))
        elif op == "channel-shake":
            write_track(stream, line, node.get("amplitude", 0), (0, 0, 8))
            write_track(stream, line, node.get("frequency", 1), (1, 0, 100))
            write_track(stream, line, node.get("redScale", 1), (1, 0, 8))
        elif op == "converging-lens":
            line(stream, number(node.get("radius", 100), 1, 1000))
            write_track(stream, line, node.get("convergence", 0), (0, -100, 100))
        elif op in ("barrel-lens", "pincushion-lens"):
            write_track(stream, line, node.get("fov", 0), (0, 0, 150 if op == "pincushion-lens" else 162))
        elif op == "fill":
            color, use_alpha = node.get("color"), node.get("useAlpha", True)
            if type(use_alpha) is not bool or not isinstance(color, list) or len(color) != 3:
                raise ValueError("Expected RGB fill and optional alpha flag")
            line(stream, *(number(value, 0, 255) for value in color), int(use_alpha))
        elif op == "fisheye":
            write_track(stream, line, node.get("amount", 0), (0, -1, 1), angle=True)
        elif op == "inflate":
            write_track(stream, line, node.get("amount", 0), (0, 0, 1))
        elif op == "photo-plane":
            zoom = node.get("zoom", [])
            if not isinstance(zoom, list) or len(zoom) > 12:
                raise ValueError("Invalid plane zoom table")
            line(stream, number(node.get("fov", 40), 1, 160),
                 number(node.get("roll", 0), -360, 360), len(zoom))
            previous = -1
            for row in zoom:
                if not isinstance(row, list) or len(row) not in (2, 4) or number(row[0], 0, 65536) <= previous:
                    raise ValueError("Expected increasing aspect breakpoints")
                previous = row[0]
                shift = row[2:] or [0, 0]
                line(stream, previous, number(row[1], .01, 16), *(number(v, -8, 8) for v in shift))
            write_track(stream, line, node.get("scale", 1), (1, .01, 16))
            for key in ("spin", "turn"):
                write_track(stream, line, node.get(key, 0), (0, -36000, 36000))
        elif op == "drop-shadow":
            line(stream, number(node.get("radius", 0), 0, 128), number(node.get("angle", 0), -360, 360),
                 number(node.get("distance", 0), 0, 1080), number(node.get("opacity", 1), 0, 1))
        elif op in ("axis-blur", "gaussian-blur", "directional-blur"):
            vertical = node.get("vertical", op != "gaussian-blur")
            if type(vertical) is not bool:
                raise ValueError("Invalid blur direction")
            line(stream, number(node.get("strength", 1), 0, 1),
                 number(node.get("quality", .5), 0, 1), number(node.get("dither", 0), 0, 1),
                 int(vertical))
            write_track(stream, line, node.get("amount", 0), (0, 0, 200))
        elif op == "caustics":
            lamp = node.get("lamp", [.5, .5])
            distant = node.get("distant", False)
            if type(distant) is not bool or not isinstance(lamp, list) or len(lamp) != 2:
                raise ValueError("Invalid caustic lamp")
            line(stream, number(node.get("quality", .5), .01, 1),
                 number(node.get("refract", 1.33), 1, 2),
                 number(node.get("caustic", 0), 0, 1), int(distant),
                 *(number(x, -1, 2) for x in lamp))
            write_track(stream, line, node.get("height", .25), (.25, 0, 2))
            write_track(stream, line, node.get("smooth", 5), (5, 0, 100))
            write_track(stream, line, node.get("light", 0), (0, 0, 2))
        elif op in ("exposure", "adjustment-exposure"):
            write_track(stream, line, node.get("amount", 0), (0, -10, 10))
        elif op in ("linear-wipe", "circle-wipe"):
            line(stream, number(node.get("rotation", 0), -360, 360),
                 number(node.get("feather", 0), 0, 1), int("wideProgress" in node))
            write_track(stream, line, node.get("progress", 0), (0, 0, 1))
            if "wideProgress" in node:
                write_track(stream, line, node["wideProgress"], (0, 0, 1))
        elif op == "pin-left":
            for key in ("top", "bottom"):
                write_track(stream, line, node.get(key, 0), (0, -16, .999))
        elif op == "window":
            pose = node.get("pose", {})
            inner = node.get("inner", False)
            mirror = node.get("mirror", False)
            bridge = node.get("bridgeAtStop", False)
            local_padding = node.get("localPadding", False)
            half_open = node.get("halfOpen", False)
            angles = {"pitch", "yaw"}
            if (type(bridge) is not bool or type(local_padding) is not bool or type(half_open) is not bool
                    or not isinstance(pose, dict) or set(pose) - WINDOW.keys() - angles
                    or type(inner) is not bool or type(mirror) is not bool):
                raise ValueError("Invalid window parameters")
            if ("parentPath" in node) != ("parentAnchor" in node):
                raise ValueError("Parent position requires a pivot")
            tilted = bool(angles & pose.keys())
            line(stream, int(inner) + 2 * int(mirror) + 4 * int("anchor" in node)
                 + 8 * int("path" in node) + 16 * int("parentScale" in node) + 32 * int(bridge)
                 + 64 * int(tilted) + 128 * int(local_padding) + 256 * int("parentPath" in node)
                 + 512 * int(half_open))
            if "anchor" in node:
                anchor = node["anchor"]
                if not isinstance(anchor, list) or len(anchor) != 2:
                    raise ValueError("Invalid layer anchor")
                line(stream, *(number(value, -8, 8) for value in anchor))
            if "path" in node:
                write_path(stream, line, node["path"])
            if "parentScale" in node:
                write_track(stream, line, node["parentScale"], (1, 0, 32))
            if "parentPath" in node:
                anchor = node["parentAnchor"]
                if not isinstance(anchor, list) or len(anchor) != 2:
                    raise ValueError("Invalid parent pivot")
                line(stream, *(number(value, -8, 8) for value in anchor))
                write_path(stream, line, node["parentPath"])
            if tilted:
                for key in ("pitch", "yaw"):
                    write_track(stream, line, pose.get(key, 0), WINDOW["degrees"], angle=True)
            for key, bounds in WINDOW.items():
                write_track(stream, line, pose.get(key, bounds[0]), bounds, angle=key in ("cx", "cy", "degrees"))
        elif op == "blend":
            mode, matte = node.get("mode", "normal"), node.get("matte", "none")
            if (mode not in ("normal", "add", "screen", "lighten", "multiply", "overlay", "soft-light", "color-burn", "color-dodge", "interpolate", "darker-color")
                    or matte not in ("none", "alpha", "luma", "inverse-alpha", "inverse-luma")):
                raise ValueError("Invalid graph blend")
            line(stream, mode, matte)
            write_track(stream, line, node.get("opacity", 1), WINDOW["opacity"])
        elif op == "flicker":
            line(stream, number(node.get("seed", 0), 0, 1))
            write_track(stream, line, node.get("amplitude", 0), (0, 0, 1))
            write_track(stream, line, node.get("frequency", 0), (0, 0, 100))
        elif op == "turbulence":
            if type(node.get("mirror", False)) is not bool:
                raise ValueError("Invalid turbulence border")
            line(stream, number(node.get("pitch", 1), 1, 8),
                 number(node.get("quality", 1), .25, 1), int(node.get("mirror", False)))
            if token == "fractal-turbulence":
                pinned = node.get("pinEdges", False)
                if type(pinned) is not bool:
                    raise ValueError("Invalid turbulence edge pinning")
                line(stream, number(node.get("complexity", 1), 1, 10), int(pinned))
            write_track(stream, line, node.get("amount", 0), (0, 0, 1))
            write_track(stream, line, node.get("evolution", 0), (0, -36000, 36000))
        elif op == "vignette":
            tint = node.get("tint")
            if not isinstance(tint, list) or len(tint) != 3:
                raise ValueError("Expected RGB tint")
            line(stream, *(number(v, 0, 1) * 255 for v in tint),
                 number(node.get("midpoint", .5), 0, 1), number(node.get("rounding", 0), 0, 1),
                 number(node.get("feather", 1), 0, 1))
            write_track(stream, line, node.get("amount", 0), (0, 0, 1))
        elif op == "soft-key":
            low = number(node.get("lower", 0), 0, 1)
            line(stream, low, number(node.get("upper", 1), low + .001, 1),
                 number(node.get("edge", 1), .001, 1), number(node.get("intensity", 1), 0, 1))
        elif op == "chroma-key":
            color = node.get("color")
            first = node.get("keyOnPlane", False)
            if not isinstance(color, list) or len(color) != 3 or type(first) is not bool:
                raise ValueError("Invalid chroma key")
            line(stream, *(number(c, 0, 1) * 255 for c in color),
                 number(node.get("threshold", 1), 0, 1),
                 number(node.get("smoothness", 0), 0, 1), int(first))
        elif op == "neutral-key":
            if type(node.get("white")) is not bool:
                raise ValueError("Invalid neutral key")
            line(stream, int(node["white"]))
            if "smoothness" in node:
                line(stream, number(node["smoothness"], 0, 1))
        elif op in ("brightness", "saturation"):
            write_track(stream, line, node.get("amount", 0), (0, -1, 1))
        elif token == "offset-zoom":
            line(stream, number(node["centerY"], -1, 2))
            write_track(stream, line, node.get("amount", 0), (0, -1.25, 1.25))
        elif op == "centered-zoom":
            write_track(stream, line, node.get("amount", 0), (0, 0, 1.25))
            write_track(stream, line, node.get("centerY", .5), (.5, -1, 2))
        elif op == "zoom-blur":
            write_track(stream, line, node.get("amount", 0), (0, 0, 1))
        elif op == "straight-add":
            write_track(stream, line, node.get("opacity", 1), WINDOW["opacity"])
        elif op == "clip-exposure":
            write_track(stream, line, node.get("amount", 0), (0, -10, 10))
        elif op == "fold-sheet":
            bounds = node.get("bounds", [0, 1])
            color = node.get("color", [0, 0, 0])
            use_alpha = node.get("useAlpha", True)
            side = node.get("side", "both")
            material = node.get("material", "texture")
            if (type(use_alpha) is not bool or not isinstance(bounds, list) or len(bounds) != 2 or
                    not isinstance(color, list) or len(color) != 3 or
                    side not in ("both", "front", "back") or material not in ("texture", "solid", "shadow")):
                raise ValueError("Invalid folded sheet")
            left, right = (number(value, 0, 1) for value in bounds)
            if left >= right:
                raise ValueError("Invalid fold span")
            line(stream, left, right, int(use_alpha), side, material, *(number(value, 0, 255) for value in color))
            write_path(stream, line, node.get("path"))
            write_track(stream, line, node.get("degrees", 0), (0, -36000, 36000))
            write_track(stream, line, node.get("radius", 0), (0, 0, 1))
            write_track(stream, line, node.get("blur", 0), (0, 0, 200))
            write_track(stream, line, node.get("quality", .5), (.5, 0, 1))
        elif op == "sheet-bulge":
            write_track(stream, line, node.get("bend", 0), (0, -25, 25))
        elif op == "page-peel":
            line(stream, number(node.get("radius"), .0001, 1))
            write_path(stream, line, node.get("path"))
        elif op == "arc-shutter":
            samples = node.get("samples", 24)
            if type(samples) is not int or not 2 <= samples <= 64:
                raise ValueError("Invalid arc shutter sample count")
            line(stream, samples, number(node.get("aperture", 1), 0, 2),
                 number(node.get("center", -.25), -1, 1), number(node.get("lag", 1 / 30), 0, 1))
            write_path(stream, line, node.get("path"))
            write_track(stream, line, node.get("degrees", 0), WINDOW["degrees"], angle=True)
        elif op in ("fixed-slide", "stepped-blur"):
            vertical = node.get("vertical", False)
            if type(vertical) is not bool:
                raise ValueError("Invalid fixed sampling axis")
            if op == "stepped-blur":
                line(stream, int(vertical), number(node.get("step", 1), 0, 32))
                write_track(stream, line, node.get("amount", 0), (0, 0, 256))
            else:
                samples = node.get("samples", 10)
                if type(samples) is not int or not 2 <= samples <= 256:
                    raise ValueError("Invalid fixed shutter sample count")
                line(stream, int(vertical), samples, number(node.get("aperture", .5), 0, 2),
                     number(node.get("center", -.25), -1, 1))
                for key in ("position", "previous"):
                    write_track(stream, line, node.get(key, .5), (.5, -16, 16))
        elif op == "shutter-x":
            samples = node.get("samples", [12, 24])
            if (not isinstance(samples, list) or len(samples) != 2
                    or any(type(x) is not int for x in samples)
                    or not 2 <= samples[0] <= samples[1] <= 256):
                raise ValueError("Invalid shutter sample bounds")
            line(stream, number(node.get("aperture", .5), 0, 2),
                 number(node.get("center", -.25), -1, 1), *samples)
            for key in ("position", "previous"):
                write_track(stream, line, node.get(key, .5), (.5, -16, 16))
        elif op in ("dust-disperse", "graded-tone", "harmonic-shake", "chroma-lens"):
            write_track(stream, line, node.get("amount", 0), (0, 0, 1))
        elif op == "animated-glow":
            write_track(stream, line, node.get("amount", 0), (0, 0, 8))
            write_track(stream, line, node.get("radius", 0), (0, 0, 2000))
        elif op == "glow":
            line(stream, number(node.get("quality", 1), .5, 1),
                 number(node.get("threshold", .64), 0, 1), number(node.get("radius", 288), 0, 2000))
            write_track(stream, line, node.get("exposure", 1), (1, 0, 8))
        elif op == "print-grain":
            write_track(stream, line, node.get("amount", 0), (0, 0, 1))
        elif op == "print-dots":
            inverse = node.get("inverse", False)
            if type(inverse) is not bool:
                raise ValueError("Invalid ink polarity")
            line(stream, number(node.get("frequency"), 1, 2048), number(node.get("angle", 0), -360, 360),
                 number(node.get("softness", 0), 0, 1), int(inverse),
                 number(node.get("quality", .5), .1, 1))
        elif op == "aperture":
            write_track(stream, line, node.get("radius", 0), (0, 0, 500))
            write_track(stream, line, node.get("convergence", 0), (0, -100, 100))
        elif op == "water-offset":
            line(stream, number(node.get("depth"), -1, 1))
        elif op == "displace":
            for axis in ("dx", "dy"):
                write_track(stream, line, node.get(axis, 0), (0, -2, 2))
        elif op == "spectral-glow":
            radius = node.get("radius", 50)
            if type(radius) is not int or not 0 <= radius <= 100:
                raise ValueError("Expected integer glow radius")
            line(stream, radius, number(node.get("resolution", .2), .05, 1))
            write_track(stream, line, node.get("amount", 1), (0, 0, 4))
            write_track(stream, line, node.get("threshold", .6), (0, 0, 1))
        elif op == "sway":
            line(stream, number(node.get("lag", 0), 0, 1), number(node.get("weight", 1), 0, 1))
            write_path(stream, line, node.get("path"))
            write_track(stream, line, node.get("degrees", 0), WINDOW["degrees"], angle=True)
        elif op == "center-wave":
            line(stream, number(node.get("wavelength", 100), 1, 8192),
                 number(node.get("frequency", 1), -100, 100), number(node.get("phase", 0), -1, 1))
            write_track(stream, line, node.get("amount", 0), (0, -100, 100))
        elif op == "shadow-highlights":
            line(stream, number(node.get("shadows", 0), -1, 1),
                 number(node.get("highlights", 0), -1, 1))
            write_track(stream, line, node.get("opacity", 1), (1, 0, 1))
        elif op == "gamma-blur":
            write_track(stream, line, node.get("amount", 0), (0, 0, 256))
        elif op == "wave":
            if node.get("mode") not in ("water", "fire", "smoke", "caustics"):
                raise ValueError("Invalid displacement profile")
            line(stream, node["mode"])
    return textures
