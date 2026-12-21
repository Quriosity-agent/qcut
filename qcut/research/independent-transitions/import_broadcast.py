"""Pinned input layouts for fixed texture sets and broadcast interference."""

_GRADE = ("AmazingFeature/effects/lumi_adjust/resource", "lut_combine_all", (0,))

_LAYOUTS = {
    "hologram": (("AmazingFeature/image", "filter", (0,)),),
    "freeze-panels": (
        *(("AmazingFeature/image", name, (0,))
          for name in ("dark", "shadow1", "shadow2", "shadow3")),
        *((f"AmazingFeature/seq/{name}", name + "_{}", frames)
          for name, frames in (
              *((f"film1{suffix}", range(3, 6)) for suffix in ("", "a", "b", "c", "d")),
              ("film2", (0,)), ("film2a", (2, 3)), ("film2b", (2, 3)), ("film2c", (0,)),
              ("film3", range(4)), ("film3a", range(3)), ("film3b", range(4)),
          )),
    ),
    "spring-flare": (
        ("AmazingFeature/seq/a", "a_{}", range(53)),
        ("AmazingFeature/seq/b", "b_{}", range(54)),
        ("AmazingFeature/image", "coldCol", (0,)),
    ),
    "film-hold": (
        ("AmazingFeature/seq/clipname2", "clipname2_{:03d}", range(1, 31)),
        ("AmazingFeature/image", "Filter", (0,)),
        ("AmazingFeature/image", "Filter_Exposure", (0,)),
    ),
    "magnifier": tuple(("AmazingFeature/image", name, (0,)) for name in
                       ("10_12", "9", "7", "Mask_00000", "4", "2")),
    "gold-spots": (
        ("AmazingFeature/image", "filter_bg", (0,)),
        ("AmazingFeature/image", "warmColor", (0,)),
    ),
    "pulse-white": (("AmazingFeature/seq/mask_2", "mask_{:03d}", range(31)),),
    "cyan-sweep": (
        ("AmazingFeature/seq/a", "{:02d}", range(30)),
        ("AmazingFeature/image", "filter_1", (0,)),
    ),
    "tunnel": (
        ("AmazingFeature/seq/1", "1_{:05d}", range(32)),
        ("AmazingFeature/image", "nn1", (0,)),
        ("AmazingFeature/image", "nn2", (0,)),
    ),
    "box-zoom": (("AmazingFeature/seq/src1", "src1_{:05d}", range(44)),),
    "spotlight": (
        ("AmazingFeature/seq/dust", "dust_{:02d}", range(16, 58)),
        ("AmazingFeature/seq/spotlight", "spotlight_{:02d}", range(16, 58)),
        ("AmazingFeature/seq/spotlightMask", "spotlightMask_{:02d}", range(16, 56)),
        ("AmazingFeature/seq/curtain", "curtain_{:02d}", range(16, 58)),
        ("AmazingFeature/seq/displacement", "displacement_{:02d}", range(31, 46)),
        ("AmazingFeature/seq/filter", "filter_{:02d}", range(30, 49)),
        _GRADE,
        ("AmazingFeature/effects/lumi_adjust/image", "n1", (0,)),
        ("AmazingFeature/effects/lumi_adjust/image", "n2", (0,)),
    ),
    "arc-flash": (("AmazingFeature/seq/guangxiao","guangxiao_{:04d}",range(37,78)),("AmazingFeature/image","filter1",(0,))),
    "lightning": (("AmazingFeature/xshader/resource1/seq/lightning", "lightning{:02d}", range(69)),),
    "camera-flash": (
        ("AmazingFeature/image", "landscape", (0,)),
        ("AmazingFeature/seq/Untitled", "{:03d}", range(20, 60)),
        *(("AmazingFeature/image", name, (0,)) for name in ("9-16", "3-4", "1-1", "4-3", "16-9")),
    ),
    "gold-dust": (("AmazingFeature/resource/images", "bW", (0,)),),
    "flip-rush": (_GRADE,),
    "glitch-blur": (
        _GRADE,
        ("AmazingFeature/effects/lumi_adjust/image", "p1", (0,)),
        ("AmazingFeature/effects/lumi_adjust/image", "p2", (0,)),
    ),
    "viewfinder": tuple(("AmazingFeature/image", name, (0,)) for name in
                        ("shutter", "focus0", "focus1", "line0", "line1", "line2", "line3")),
    "paper-drop": (
        ("AmazingFeature/image", "paper", (0,)),
        *((f"AmazingFeature/image/{axis}", piece + suffix, (0,))
          for axis in ("horz", "vert") for piece in ("left", "mid", "right")
          for suffix in ("", "Mask")),
    ),
    "tv-lines": (("AmazingFeature/seq/11", "11_{:05d}", (0, *range(2, 16))),),
    "tv-blocks": (
        ("AmazingFeature/seq/12", "11_{:05d}", (5,)),
        ("AmazingFeature/seq/12", "22_{:05d}", (4,)),
    ),
    "black-tiles": (
        ("AmazingFeature/xshader/resource1/seq16-9", "heng{}", range(1, 23)),
        ("AmazingFeature/xshader/resource1/seq9-16", "shu{}", range(1, 23)),
    ),
    "snow-glitch": (("AmazingAuto_out/xshader/resource1", "noiseTexture", (0,)),),
}


def write_broadcast(stream, package, timing, *, line, write_texture, sequence_frames):
    mode, count, offset, split, cut = timing
    if mode == "convergence":
        from import_convergence import write_convergence
        write_convergence(stream, package, timing, line=line, write_texture=write_texture,
                          sequence_frames=sequence_frames)
        return True
    if mode not in _LAYOUTS:
        return False
    if count != len(_LAYOUTS[mode][0][2]) or (offset, split, cut) != (0, 0, .5):
        raise ValueError("Invalid broadcast timing")

    def frames(folder, pattern, indices):
        for index in indices:
            path = package / folder / (pattern.format(index) + ".png")
            if not path.resolve(strict=True).is_relative_to(package.resolve()):
                raise ValueError("Plate outside the transition package")
            if path.is_symlink() or not path.is_file():
                raise ValueError("Expected a regular file for each broadcast plate")
            # The authored warm palette is a JPEG stored with a PNG extension.
            yield from sequence_frames(
                path, jpeg=mode == "gold-spots" and pattern == "warmColor",
                keep_rgb=mode == "paper-drop" and pattern == "paper",
            )

    line(stream, *timing)
    for spec in _LAYOUTS[mode]:
        write_texture(stream, frames(*spec))
    if mode == "box-zoom" and (package / "AmazingFeature/image/warmColor.png").exists():
        write_texture(stream, frames("AmazingFeature/image", "warmColor", (0,)))
    return True
