"""Tracked effect landmarks in top-left input pixels, pose in radians."""
import os
import sys
from copy import copy
from pathlib import Path

import numpy as np


def packet(*, result, width, height, camera=None):
    values = np.zeros(216, dtype="<f4")
    if result is not None:
        points = np.asarray(result["faces"])
        if points.shape != (1, 106, 2):
            raise ValueError("expected one 106 point face")
        values[0] = 1
        values[1:213:2] = points[0, :, 0] * width
        values[2:213:2] = (1 - points[0, :, 1]) * height
        metadata = result["metadata"]
        values[-3:] = (metadata["yaw"][0], metadata["pitch"][0], result["rolls"][0])
        if not np.isfinite(values).all():
            raise ValueError("nonfinite landmark or pose")
    if camera is None:
        return values.tobytes()
    transform = np.zeros(12, dtype="<f4")
    if result is None:
        camera(points=None)
    else:
        if "algorithm_size" in result:
            pose = camera(points=result["camera_points"], algorithm_size=result["algorithm_size"])
        else:
            pixels = result.get("camera_points")
            pose = camera(points=values[1:213].reshape(106, 2).copy() if pixels is None else pixels)
        if pose is not None:
            pose = np.asarray(pose, dtype="<f4")
            if pose.shape != (12,) or not np.isfinite(pose).all():
                raise ValueError("invalid effect camera transform")
            transform = pose
    return values.tobytes() + transform.tobytes()


def effect_algorithm_size(*, width, height, lumi=False, multi_face=False, portrait=False, head_segment=False):
    # Paired captures rotate the declared blit to match the canvas.
    min_width, min_height = (360, 640) if lumi else (128, 224)
    if head_segment:
        min_width = min_height = 720
    if portrait:
        min_width, min_height = 240, 467
    if multi_face and width > height:
        min_width, min_height = min_height, min_width
    if width <= min_width or height <= min_height:
        return width, height
    if width * min_height >= height * min_width:
        return width * min_height // height, min_height
    return min_width, height * min_width // width


def specialized_models(*, root):
    from effect_face_alignment import MODEL_SHA256
    from effect_face_ssd import MODEL_FILENAME

    paths = [root / MODEL_FILENAME, *(root / name for name, _ in MODEL_SHA256.values())]
    if not any(path.exists() or path.is_symlink() for path in paths):
        return False
    if any(path.is_symlink() or not path.is_file() for path in paths):
        raise ValueError("incomplete effect face model bundle")
    return True


def managed_face_root(*, flags):
    key = "--effect-models"
    if key not in flags:
        return None
    index = flags.index(key) + 1
    if index == len(flags) or flags.count(key) != 1:
        raise ValueError("exactly one effect model directory required")
    root = Path(flags[index])
    if not root.is_absolute() or root.is_symlink() or not root.is_dir():
        raise ValueError("invalid effect model directory")
    from effect_face_camera import CALIBRATION

    camera = root / CALIBRATION
    if camera.is_symlink() or not camera.is_file() or not specialized_models(root=root):
        raise ValueError("incomplete effect face model bundle")
    return root


def capture_models(*, root):
    from effect_face_alignment import load_effect_alignment
    from effect_face_ssd import EffectFaceDetector, MODEL_FILENAME

    return EffectFaceDetector(model=root / MODEL_FILENAME), load_effect_alignment(root=root)


def prepare_camera(*, heads):
    from importlib import import_module

    import_module("cv2")
    for head in heads:
        head.prepare()


def defer_camera(*, heads):
    from concurrent.futures import ThreadPoolExecutor

    pool = ThreadPoolExecutor(max_workers=1)
    try:
        return pool.submit(prepare_camera, heads=heads)
    finally:
        pool.shutdown(wait=False)


def reader(*, root, width, height, timeline=False, lumi=False, continuous_detection=False, multi_face=False,
           prepared=None, warm_camera=False, model_root=None, detail_root=None, portrait=False, mesh_root=None, eyes=False,
           lumi_fill=False, single_face=False, base_alignment=False, panel=False, head_segment=False, makeup=False,
           iris=None):
    from algorithm_frame import resize_rgba
    from body_face_metadata import FaceMetadata
    from body_face_slots import BodyFaceSlot
    from body_video_face_sequence import BodyVideoFaceSequence

    if single_face and not (detail_root is not None and multi_face):
        raise ValueError("single-face detail requires paired capture")
    if lumi_fill and (mesh_root is None or model_root is None or eyes or prepared is not None or portrait):
        raise ValueError("Lumi face fill requires an independent mesh with partial-face models")
    if base_alignment and (prepared is not None or model_root is None or detail_root is not None or lumi_fill):
        raise ValueError("base alignment requires the managed partial-face model without extra geometry")
    specialized = prepared is not None or model_root is not None or specialized_models(root=root)
    video_seed = lumi_fill or base_alignment
    # Some Seek effects detect on every frame with the smaller 128x224 blit.
    continuous_capture = specialized and (lumi or continuous_detection)

    detail = None
    if iris is not None and (not makeup or not callable(iris)):
        raise ValueError("iris tracking requires combined face and eyelid surfaces")
    if makeup and (eyes or mesh_root is None):
        raise ValueError("combined makeup requires face and eyelid surfaces")
    if eyes and mesh_root is None:
        raise ValueError("eye surfaces require mesh calibration")
    if mesh_root is not None and detail_root is None:
        raise ValueError("effect mesh requires detail refinement")
    if detail_root is not None:
        if not (specialized and lumi and multi_face):
            raise ValueError("detail refinement requires a paired effect face layout")
        from effect_detail import DetailModel
        from extra_sampling import initialize_extra

        detail = DetailModel(root=root, folder=detail_root)
        if mesh_root is not None:
            from effect_mesh import MeshModel, seed_mesh
            detail = MeshModel(root=root, folder=mesh_root, detail=detail,
                               image_size=(width, height), eyes=eyes, makeup=makeup, iris=iris)

    class EffectSlot(BodyFaceSlot):
        def accept(self, *, result, size):
            super().accept(result=result, size=size)
            if mesh_root is not None:
                slot = next(i for i, value in enumerate(sequence.slots) if value is self)
            if self.new:
                self.filter = FaceMetadata()
                if lumi_fill:
                    from alignment_sequence import VideoFaceCrops
                    self.engine.video_crops = sequence.mesh_crops.setdefault(slot, VideoFaceCrops())
                if detail is not None:
                    self.engine.detail = detail
                    initial = initialize_extra(seed=self.points, size=size, contour_scale=1 if lumi_fill else 10)
                    self.engine.state = (initial if mesh_root is None else
                                         seed_mesh(primary=initial, size=size, seed=sequence.mesh_seeds.get(slot)))
            else:
                self.pose = self.filter.update(result, size=size)
                if mesh_root is not None:
                    sequence.mesh_seeds[slot] = self.engine.state.seed
            if specialized:
                from alignment_sequence import partial_effect_face
                from effect_face_alignment import accept_effect

                seed_key = 160 if video_seed else 'seed120'
                head = result['heads'][seed_key if self.new else 120]
                if not video_seed:
                    self.confidence = accept_effect(probability=head['prob'], seed=self.new, partial=self.engine.partial)
                yaw = head['fc_yaw'].item() if self.new else self.filter.current[0]
                self.engine.partial = partial_effect_face(points=self.points, size=size, yaw=yaw, previous=self.engine.partial)

    class EffectSequence(BodyVideoFaceSequence):
        slot_class = EffectSlot
        # The package limit applies to ranked SSD boxes before seed rejection.
        face_capacity = 1 if single_face or (head_segment and not lumi_fill) else BodyVideoFaceSequence.face_capacity
        # A timeline seek must show its first image. Normal video publishes
        # the seed on the following frame and rechecks loss at detector ticks.
        continuous_detection = continuous_capture
        parallel_detection = video_seed
        warmup_seed = timeline and not continuous_detection
        retry_on_loss = False

        def reset(self):
            super().reset()
            self.mesh_seeds = {}
            self.mesh_crops = {}

        def _load_models(self):
            if video_seed:
                # Keep video visibility gates for full faces. Partial faces use the specialized 120 px tracker.
                from effect_face_alignment import EffectFaceHead
                super()._load_models(fold_windows=True)
                self.models["partial120"] = EffectFaceHead(root=model_root, key="partial120")
                return
            if not specialized:
                return super()._load_models()
            self.detector, self.models = prepared or capture_models(root=model_root or root)

    sequence = EffectSequence(runtime=root.parent)
    size = effect_algorithm_size(width=width, height=height, lumi=lumi, multi_face=multi_face,
                                 portrait=portrait, head_segment=head_segment)

    cold = warm_camera and prepared is None
    pending = None

    def detect(*, rgba):
        nonlocal cold, pending

        algorithm = rgba if rgba.shape[:2] == (size[1], size[0]) else resize_rgba(frame=rgba, size=size)
        data, _ = sequence.update(algorithm=algorithm)
        # Only a cold start with no published subject needs speculative work.
        if cold:
            cold = False
            if data is None:
                pending = defer_camera(heads=tuple(sequence.models.values()) if specialized else ())
        if data is None:
            return None
        if pending is not None:
            # OpenCV swaps its module during bootstrap. Join before solving any pose.
            pending.result()
            pending = None
        published = sorted((s for s in sequence.slots if s.active and not s.new), key=lambda s: s.identifier)

        def subject(index):
            slot = published[index]
            value = {"faces": data["faces"][index:index+1], "rolls": data["rolls"][index:index+1],
                    "metadata": slot.pose, "identifier": slot.identifier, "camera_points": slot.points.copy(),
                     "algorithm_size": size}
            if mesh_root is not None:
                value["vertices"] = slot.engine.state.vertices
                if makeup:
                    value["eyelids"] = slot.engine.state.eyelids
                if iris is not None:
                    value["pupils"] = slot.engine.state.pupils
            return value

        if not multi_face:
            primary = subject(0)
            if lumi and len(published) > 1:
                primary["camera_peers"] = [subject(i) for i in range(1, len(published))]
            return primary
        indices = range(len(published))
        if detail is None and not panel and len(published) > 2:
            def area(i):
                box = published[i].box
                return box[2] * box[3]
            indices = sorted(sorted(indices, key=area, reverse=True)[:2])
        return [subject(i) for i in indices]

    detect.reset = sequence.reset
    return detect


def tracked_packets(*, subjects, cameras, camera, width, height, count):
    from body_face_slots import FACE_SLOT_COUNT

    # Lumi solves published faces before selecting a drawing slot. A face promoted
    # without an empty frame already has a filtered pose, even with one sprite.
    limit = FACE_SLOT_COUNT if count == 1 else count
    if len(subjects) > limit or len({s["identifier"] for s in subjects}) != len(subjects):
        raise ValueError("invalid effect face slots")
    active = {}
    packets = []
    for face in subjects:
        identifier = face["identifier"]
        tracker = cameras.get(identifier)
        if tracker is None and camera is not None:
            tracker = copy(camera)
            tracker(points=None)
        active[identifier] = tracker
        encoded = packet(result=face, width=width, height=height, camera=tracker)
        if len(packets) < count:
            packets.append(encoded)
    if len(packets) < count:
        blank = packet(result=None, width=width, height=height, camera=camera)
        packets.extend([blank] * (count - len(packets)))
    return active, b"".join(packets)


def warp_fill_packet(subjects, *, width, height):
    from effect_mesh import crowd_packet

    # Mesh paint covers every published subject. WarpX consumes two identified slots.
    pair = (subjects or [])[:2]
    _, landmarks = tracked_packets(subjects=pair, cameras={}, camera=None,
                                   width=width, height=height, count=2)
    return crowd_packet(subjects) + track_header(pair) + landmarks


def track_header(subjects):
    import struct

    # Zero is the empty slot, including when the tracker assigns subject zero.
    tags = [s["identifier"] + 1 for s in subjects]
    if any(not 0 < k <= 0xffffffff for k in tags):
        raise ValueError("invalid tracked face identifiers")
    return struct.pack("<II", *(tags + [0] * (2 - len(tags))))


def serve(*, source, sink, width, height, detect, camera=None, managed=False, lumi=False, multi_face=False,
          encode=None, track_ids=False, portrait=False, primary_camera=False, panel=False, panel_mesh=None,
          head_segment=False):
    count = 2 if multi_face and not primary_camera else 1
    if panel and (not (multi_face and managed and lumi) or track_ids or primary_camera or encode is not None):
        raise ValueError("incompatible panel capture")
    if panel or (primary_camera and panel_mesh is not None):
        from body_face_slots import FACE_SLOT_COUNT
        count = FACE_SLOT_COUNT
    if primary_camera and (not multi_face or camera is None or track_ids):
        raise ValueError("a primary pose requires paired camera capture")
    if track_ids and (not multi_face or encode is not None):
        raise ValueError("tracked identifiers require the two-face landmark protocol")
    cameras = {}
    previous = None
    size = effect_algorithm_size(width=width, height=height, lumi=lumi, multi_face=multi_face,
                                 portrait=portrait, head_segment=head_segment)
    protocol = managed and os.environ.get("QCUT_EFFECT_LANDMARK_PROTOCOL") == "1"
    if protocol and (camera is not None or "--portrait-mode" in sys.argv or "--baoman-models" in sys.argv):
        # A blank lead-in must not push OpenCV import into a later frame deadline.
        from importlib import import_module
        import_module("cv2")
    bootstrap = protocol
    while True:
        command = source.read(1) if managed else b'F'
        if not command:
            return
        if command == b'R':
            detect.reset()
            cameras.clear()
            if camera is not None:
                camera(points=None)
            previous = None
            sink.write(b'R')
            sink.flush()
            continue
        if command not in (b'S', b'F'):
            raise ValueError("invalid effect frame command")
        if bootstrap:
            # Wait for the first request so deferred and idle workers never emit unsolicited bytes.
            sink.write(b'B')
            sink.flush()
            bootstrap = False
        w, h = size if command == b'S' else (width, height)
        length = w * h * 4
        data = source.read(length)
        if not data and not managed:
            return
        if len(data) != length:
            raise EOFError("truncated effect frame")
        rgba = np.frombuffer(data, np.uint8).reshape(h, w, 4)
        result = detect(rgba=rgba)
        if protocol:
            sink.write(b'D')
        if encode is not None and not primary_camera:
            sink.write(encode(result))
        elif multi_face or (lumi and camera is not None):
            subjects = result or []
            if result and not multi_face:
                subjects = [result, *result.get("camera_peers", ())]
            cameras, encoded = tracked_packets(subjects=subjects, cameras=cameras, camera=camera,
                                                width=width, height=height,
                                                count=count)
            if panel_mesh is not None:
                encoded += panel_mesh(packed=encoded, width=width, height=height)
            if encode is not None:
                encoded = encode(result) + encoded
            sink.write(track_header(subjects) + encoded if track_ids else encoded)
        else:
            current = result.get("identifier") if result is not None else None
            # A different slot can take over without an intervening empty frame.
            if camera is not None and previous is not None and current is not None and previous != current:
                camera(points=None)
            previous = current
            sink.write(packet(result=result, width=width, height=height, camera=camera))
        del data, rgba, result
        sink.flush()


def validate_size(width, height):
    if min(width, height) < 1 or max(width, height) > 4096 or width * height > 1920 * 1080:
        raise ValueError("invalid effect dimensions")


_SCENES = (None, "sprite", "vertical", "portrait")


def scene_flag(*, flags):
    if "--scene-camera" not in flags:
        return None
    index = flags.index("--scene-camera") + 1
    if flags.count("--scene-camera") != 1 or index >= len(flags) or flags[index] not in _SCENES[1:]:
        raise ValueError("invalid scene camera")
    return flags[index]


def read_layout(*, source):
    import struct

    data = source.read(5)
    if not data:
        return None
    if len(data) != 5:
        raise EOFError("truncated capture layout")
    width, height, flags = struct.unpack("<HHB", data)
    validate_size(width, height)
    scene = _SCENES[flags >> 6]
    compact_vertical = flags == 0x8d  # paired continuous timeline with the vertical camera
    if flags & 6 == 6 or (flags & 32 and not flags & 8) or (scene and (flags & 19) != 3 and not compact_vertical):
        raise ValueError("invalid capture flags")
    return width, height, dict(**({"scene": scene} if scene else {}),
                               timeline=bool(flags & 1), lumi=bool(flags & 2),
                               continuous_detection=bool(flags & 4), multi_face=bool(flags & 8),
                               landmarks_only=bool(flags & 16), **({"track_ids": True} if flags & 32 else {}))


def capture_camera(*, flags, root, width, height, scene):
    from effect_face_camera import load_camera

    solve = None
    if "--camera-library" in flags:
        from effect_face_epnp import load_solver
        index = flags.index("--camera-library") + 1
        if index >= len(flags) or flags.count("--camera-library") != 1:
            raise ValueError("camera library path required")
        solve = load_solver(path=Path(flags[index]))
    return load_camera(root=root, width=width, height=height, solve=solve, scene=scene)


def detail_layout(*, flags):
    if (len(flags) < 5 or flags[:2] != ["--managed-frames", "--detail-models"]
            or flags[3] != "--effect-models"):
        raise ValueError("paired detail and face model directories required")
    suffix = flags[5:]
    if suffix == ["--single-landmarks"]:
        return None, False, None, "single"
    mesh_root = None
    surface = None
    if len(suffix) >= 2 and suffix[0] == "--mesh-models":
        mesh_root, suffix = suffix[1], suffix[2:]
        if suffix[:1] == ["--lumi-face-fill"]:
            surface, suffix = "fill", suffix[1:]
        elif suffix == ["--lumi-warp-fill"]:
            return mesh_root, False, None, "warp"
        elif suffix == ["--single-surface"]:
            return mesh_root, False, None, "single_surface"
        elif suffix == ["--face-surfaces"]:
            return mesh_root, False, None, "crowd"
        elif suffix[:2] == ["--makeup-surfaces", "--face-camera"]:
            surface, suffix = "makeup", suffix[1:]
        elif suffix[:1] == ["--eye-surface"]:
            surface = "eyes"
            suffix = suffix[1:]
    if not suffix:
        return mesh_root, False, None, surface
    if suffix[0] != "--face-camera":
        raise ValueError("invalid detail capture mode")
    suffix = suffix[1:]
    scene = scene_flag(flags=suffix)
    if surface == "fill" and scene is not None:
        raise ValueError("Lumi fills use the base camera")
    if scene and scene != "portrait" and suffix[0] == "--scene-camera":
        suffix = suffix[2:]
    if suffix and (len(suffix) != 2 or suffix[0] != "--camera-library"):
        raise ValueError("invalid detail camera flags")
    return mesh_root, True, scene, surface


def main():
    root = Path(sys.argv[3])
    flags = sys.argv[4:]
    base_alignment = "--base-alignment" in flags
    if base_alignment and ("--managed-frames" not in flags or "--effect-models" not in flags or any(
            key in flags for key in ("--detail-models", "--focus-models", "--face-camera", "--avatar-models"))):
        raise ValueError("base alignment requires managed landmarks only")
    panel = "--panel-alignment" in flags
    if "--panel-mesh" in flags and (not panel or "--await-layout" in flags or "--face-camera" not in flags):
        raise ValueError("panel mesh requires a projected scene")
    if panel:
        required = ("--managed-frames", "--panel-alignment", "--effect-models")
        if any(flags.count(key) != 1 for key in required) or flags.count("--face-camera") > 1 or any(
                key in flags for key in ("--base-alignment", "--detail-models", "--focus-models", "--avatar-models", "--track-ids")):
            raise ValueError("panel alignment requires managed face capture")
        base_alignment = True
    if "--focus-models" in flags:
        from effect_focus import FocusReader, focus_packet

        if len(flags) != 3 or flags[:2] != ["--managed-frames", "--focus-models"]:
            raise ValueError("expected managed focus model directory")
        w, h = map(int, sys.argv[1:3])
        validate_size(w, h)
        size = effect_algorithm_size(width=w, height=h, lumi=True, multi_face=True)
        return serve(source=sys.stdin.buffer, sink=sys.stdout.buffer, width=w, height=h,
                     detect=FocusReader(root=root, folder=flags[2], size=size),
                     lumi=True, managed=True, multi_face=True, encode=focus_packet)
    model_root = managed_face_root(flags=flags)
    if "--avatar-models" in flags:
        from effect_avatar import AvatarReader, avatar_folder

        compact = flags[5:6] == ["--avatar-compact"]
        folder = avatar_folder(flags=flags[:5] + flags[6:] if compact else flags)
        w, h = map(int, sys.argv[1:3])
        validate_size(w, h)
        camera = capture_camera(flags=flags, root=model_root, width=w, height=h,
                                scene="avatar-compact" if compact else None)
        detect = reader(root=root, width=w, height=h, timeline=True, lumi=True, model_root=model_root)
        size = effect_algorithm_size(width=w, height=h, lumi=True)
        avatar = AvatarReader(folder=folder, detect=detect, camera=camera, size=size, width=w, height=h)
        return serve(source=sys.stdin.buffer, sink=sys.stdout.buffer, width=w, height=h,
                     detect=avatar, lumi=True, managed=True, encode=lambda packet: packet)
    if "--detail-models" in flags:
        from effect_detail import detail_packet

        iris = None
        makeup_mesh = None
        booth = flags[7:8] == ["--booth-surfaces"]
        styles = None
        if booth:
            from effect_makeup_styles import MakeupDetector, style_options
            styles, tail = style_options(flags=flags[10:])
            flags = flags[:10] + tail
        if booth or flags[7:8] == ["--makeup-surfaces"]:
            if flags[10:11] != ["--face-camera"]:
                raise ValueError("missing makeup scene and camera")
            from effect_panel_mesh import prepare_panel_mesh
            makeup_mesh = prepare_panel_mesh(root=root, flags=["--panel-mesh", *flags[8:10]],
                                              layout="booth" if booth else "makeup")
            flags = flags[:7] + ["--makeup-surfaces"] + flags[10:]
        mesh_root, primary_camera, scene, surface = detail_layout(flags=flags)
        if booth:
            if scene is not None or surface != "makeup":
                raise ValueError("invalid booth camera configuration")
            from effect_iris import EffectIris, pupil_packet
            iris = EffectIris(root=root)
            scene = "avatar-compact"
        w, h = map(int, sys.argv[1:3])
        validate_size(w, h)
        encode = None if primary_camera else detail_packet
        if surface == "single":
            def encode(subjects):
                return packet(result=subjects[0] if subjects else None, width=w, height=h)
        if mesh_root is not None:
            from effect_mesh import crowd_packet, eye_packet, makeup_packet, mesh_packet
            if surface == "warp":
                from functools import partial
                encode = partial(warp_fill_packet, width=int(sys.argv[1]), height=int(sys.argv[2]))
            else:
                encode = {"crowd": crowd_packet, "single_surface": crowd_packet, "fill": crowd_packet,
                          "eyes": eye_packet, "makeup": makeup_packet, None: mesh_packet}[surface]
        camera = capture_camera(flags=flags, root=model_root, width=w, height=h,
                                scene=scene) if primary_camera else None
        # The booth camera shares the makeup packet but uses effect SSD and 120 px acquisition.
        detect = reader(root=root, width=w, height=h, timeline=True, lumi=True, multi_face=True,
                        model_root=model_root, detail_root=flags[2], mesh_root=mesh_root,
                        eyes=surface == "eyes", makeup=surface == "makeup",
                        lumi_fill=not booth and surface in ("fill", "warp", "makeup"),
                        single_face=surface in ("single", "single_surface"), iris=iris)
        if booth:
            if styles:
                detect = MakeupDetector.load(detect=detect, folder=styles)

            def encode(subjects):
                payload = makeup_packet(subjects) + pupil_packet(subjects)
                return detect.encode(payload) if styles else payload
        return serve(source=sys.stdin.buffer, sink=sys.stdout.buffer, width=w, height=h, detect=detect,
                     lumi=True, multi_face=True, managed=True, encode=encode,
                     camera=camera, primary_camera=primary_camera, panel_mesh=makeup_mesh)
    prepared = None
    camera_enabled = "--face-camera" in flags
    if "--await-layout" in flags:
        # The editor can open the vision catalog before a clip has dimensions.
        if "--managed-frames" not in flags:
            raise ValueError("deferred capture requires managed frames")
        from importlib import import_module

        import_module("body_video_face_sequence")

        if not base_alignment and (model_root is not None or specialized_models(root=root)):
            prepared = capture_models(root=model_root or root)
        if not base_alignment:
            prepare_camera(heads=prepared[1].values() if prepared is not None else ())
        if os.environ.get("QCUT_EFFECT_LANDMARK_PROTOCOL") == "1":
            sys.stdout.buffer.write(b'L')
            sys.stdout.buffer.flush()
        layout = read_layout(source=sys.stdin.buffer)
        if layout is None:
            return
        w, h, options = layout
        scene = options.pop("scene", None)
        if options.pop("landmarks_only"):
            camera_enabled = False
    else:
        w, h = map(int, sys.argv[1:3])
        scene = scene_flag(flags=flags)
        options = dict(timeline="timeline" in flags, multi_face="--multi-face" in flags,
                       lumi="--lumi-face" in flags, continuous_detection="--continuous-detection" in flags)
        validate_size(w, h)
    if panel and not (options["lumi"] and options["timeline"] and options["multi_face"]
                      and camera_enabled == ("--face-camera" in flags) and not options.get("track_ids")):
        raise ValueError("panel alignment requires untagged timeline capture")
    compact_scene = (scene == "vertical" and model_root is not None and "--managed-frames" in flags
                     and options["multi_face"] and options["continuous_detection"]
                     and not options.get("track_ids") and "--track-ids" not in flags)
    if scene and not (camera_enabled and (options["lumi"] or compact_scene) and options["timeline"]):
        raise ValueError("scene capture requires a timeline camera")
    portrait = scene == "portrait"
    panel_mesh = None
    if "--panel-mesh" in flags:
        if not portrait:
            raise ValueError("panel mesh requires portrait projection")
        from effect_panel_mesh import prepare_panel_mesh
        panel_mesh = prepare_panel_mesh(root=root, flags=flags)
    camera = capture_camera(flags=flags, root=model_root or root, width=w, height=h,
                            scene="sprite" if portrait else scene) if camera_enabled else None
    track_ids = options.pop("track_ids", "--track-ids" in flags)
    warm_camera = camera is not None and "--managed-frames" in flags and "--await-layout" not in flags
    serve(source=sys.stdin.buffer, sink=sys.stdout.buffer, width=w, height=h, camera=camera, panel=panel, panel_mesh=panel_mesh,
          multi_face=options["multi_face"], track_ids=track_ids, portrait=portrait, managed="--managed-frames" in flags, lumi=options["lumi"],
          detect=reader(root=root, width=w, height=h, prepared=prepared, portrait=portrait, **options,
                        warm_camera=warm_camera, model_root=model_root, base_alignment=base_alignment, panel=panel))


if __name__ == "__main__":
    main()
