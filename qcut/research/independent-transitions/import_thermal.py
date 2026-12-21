"""Decode the local thermal palette and scale markings from ETC2/EAC blocks."""

import struct


def decode_plate(path, width, height):
    import numpy as np

    padded_width, padded_height = (width + 3) & ~3, (height + 3) & ~3
    header = struct.pack(">6s5H", b"PKM 20", 3, padded_width, padded_height, width, height)
    expected = padded_width * padded_height
    if path.is_symlink() or not path.is_file() or path.stat().st_size != len(header) + expected:
        raise ValueError("Invalid thermal plate length")
    data = path.read_bytes()
    if not data.startswith(header) or len(data) != len(header) + expected:
        raise ValueError("Expected a matching PKM 2.0 ETC2 RGBA plate")
    try:
        from texture2ddecoder import decode_etc2a8
    except ImportError as exc:
        raise ValueError("Install texture2ddecoder to import thermal plates") from exc
    bgra = decode_etc2a8(data[len(header):], padded_width, padded_height)
    rgba = np.frombuffer(bgra, np.uint8).reshape(padded_height, padded_width, 4)
    pixels = rgba[:height, :width, [2, 1, 0, 3]].copy()
    pixels[:, :, :3] = (pixels[:, :, :3].astype(np.uint16) *
                        (pixels[:, :, 3:].astype(np.uint16) + 1)) >> 8
    return pixels


def write_thermal(stream, package, write_texture):
    def plate(name, width, height):
        path = package / "AmazingFeature/image" / (name + ".pkm")
        if not path.resolve(strict=True).is_relative_to(package.resolve()):
            raise ValueError("Thermal plate outside package")
        return decode_plate(path, width, height)

    write_texture(stream, [plate("color", 2000, 1)])
    write_texture(stream, [plate("colorsucai", 31, 445)])
    for ratio, width, height in (("1-1", 703, 21), ("3-4", 703, 21), ("4-3", 943, 23),
                                 ("9-16", 703, 21), ("16-9", 1225, 23)):
        write_texture(stream, (plate(f"back/{ratio}/{ratio}{suffix}", width, height)
                               for suffix in ("A", "B")))
