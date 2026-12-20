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
FIELDS = {
    "axis-blur": {"amount", "strength", "quality", "dither", "vertical"},
    "caustics": {"height", "smooth", "light", "refract", "quality", "lamp", "distant", "caustic"},
    "exposure": {"amount"},
    "adjustment-exposure": {"amount"},
    "linear-wipe": {"progress", "wideProgress", "rotation", "feather"},
    "circle-wipe": {"progress", "wideProgress", "feather"},
    "layers": {"base", "layers"},
    "window": {"pose", "inner", "mirror"},
    "pin-left": {"top", "bottom"},
    "blend": {"mode", "matte", "opacity"},
    "displace": {"dx", "dy"},
    "tone": set(),
    "flicker": {"seed", "amplitude", "frequency"},
    "turbulence": {"amount", "evolution", "pitch", "quality", "mirror"},
    "vignette": {"tint", "midpoint", "rounding", "feather", "amount"},
    "soft-key": {"lower", "upper", "edge", "intensity"},
    "chroma-key": {"color", "threshold", "smoothness", "keyOnPlane"},
    "neutral-key": {"white", "smoothness"},
    "brightness": {"amount"},
    "saturation": {"amount"},
    "zoom-blur": {"amount"},
    "shutter-x": {"position", "previous", "center", "aperture", "samples"},
    "glow": {"quality", "exposure", "threshold", "radius"},
    "wave": {"mode"},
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


def write_track(stream, line, value, bounds):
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
        controls = [number(p, 0, 1) for p in points]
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
        masked = node["op"] == "wave" or node.get("matte", "none") != "none"
        unary = node["op"] in ("adjustment-exposure", "axis-blur", "flicker", "exposure", "glow",
                               "brightness", "tone", "saturation", "turbulence", "vignette", "soft-key", "neutral-key",
                               "chroma-key", "shutter-x", "zoom-blur")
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


def write_graph(stream, recipe, *, line, collect_textures, write_layer):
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
        line(stream, token, *deps[:2], deps[2] if len(deps) == 3 else -1, start, end, origin, rate)
        if op == "layers":
            group = node.get("layers", [])
            base = node.get("base", "clear")
            if base not in ("A", "B", "clear", "white", "black"):
                raise ValueError("Invalid layer group")
            line(stream, base, len(group))
            for item in group:
                write_layer(stream, item, textures)
        elif op == "axis-blur":
            vertical = node.get("vertical", True)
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
            if (not isinstance(pose, dict) or set(pose) - WINDOW.keys()
                    or type(inner) is not bool or type(mirror) is not bool):
                raise ValueError("Invalid window parameters")
            line(stream, int(inner) + 2 * int(mirror))
            for key, bounds in WINDOW.items():
                write_track(stream, line, pose.get(key, bounds[0]), bounds)
        elif op == "blend":
            mode, matte = node.get("mode", "normal"), node.get("matte", "none")
            if (mode not in ("normal", "add", "screen", "lighten", "multiply", "darker-color")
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
        elif op == "zoom-blur":
            write_track(stream, line, node.get("amount", 0), (0, 0, 1))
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
        elif op == "glow":
            line(stream, number(node.get("quality", 1), .5, 1),
                 number(node.get("threshold", .64), 0, 1), number(node.get("radius", 288), 0, 2000))
            write_track(stream, line, node.get("exposure", 1), (1, 0, 8))
        elif op == "displace":
            for axis in ("dx", "dy"):
                write_track(stream, line, node.get(axis, 0), (0, -2, 2))
        elif op == "wave":
            if node.get("mode") not in ("water", "fire", "smoke", "caustics"):
                raise ValueError("Invalid displacement profile")
            line(stream, node["mode"])
    return textures
