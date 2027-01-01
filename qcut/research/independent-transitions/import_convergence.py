"""Build the local convergence atlas from validated private plates."""


def write_convergence(stream, package, timing, *, line, write_texture, sequence_frames):
    from ae_video import decode_video

    if timing != ("convergence", 60, 0, 0, .5):
        raise ValueError("Invalid convergence timing")
    root = package / "AmazingFeature"

    def regular(name):
        path = root / name
        if (path.is_symlink() or not path.is_file()
                or not path.resolve(strict=True).is_relative_to(package.resolve(strict=True))):
            raise ValueError("Expected local convergence plate")
        return path

    def checked(frames, size, length):
        count = 0
        for frame in frames:
            count += 1
            if count > length or frame.shape != (size, size, 4):
                raise ValueError("Invalid convergence plate")
            yield frame
        if count != length:
            raise ValueError("Incomplete convergence plate")

    def sparks():
        for i in range(60):
            yield from sequence_frames(regular(f"seq/in/in_{i:02}.png"))

    line(stream, *timing)
    write_texture(stream, checked(sparks(), 720, 60))
    for name, size in (("filter", 512), ("mask", 500), ("dark", 1080)):
        frames = sequence_frames(regular(f"image/{name}.png"))
        write_texture(stream, checked(frames, size, 1))
    for name in ("Dark", "Middle", "Light", "Highlight"):
        # Both color channels drive UV offsets, so a one-level tie moves entire particles.
        frames = decode_video(regular(f"mp4/offset{name}.mp4"), False, flow_map=True)
        write_texture(stream, checked(frames, 500, 60))
