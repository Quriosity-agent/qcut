#!/usr/bin/env python3
"""Build public model pins from a local catalog and downloaded release folders.

python3 scripts/model-manager/generate_registry.py --catalog CATALOG --archives DIR
Each DIR/<release tag> must include manifest.json, SHA256SUMS and its assets.
Nothing is extracted or executed. Only the reviewed registry fields go to stdout.
"""

import argparse
import hashlib
import json
import re
import struct
import sys
import zipfile
import zlib
from pathlib import Path

SHOT = "jianying-model-pytorch/onnx-phase4/shot/"
CONTRACT = SHOT + "contract.json"
ARCHIVES = {"onnx": "qcut-onnx.zip", "pt": "qcut-pytorch.zip", "pt2": "qcut-pytorch.zip"}
SCENES = "filter-scenes-v1.0.0"
SCENE_NAMES = {"portrait-v15.onnx": "滤镜人像抠图 v15", "skyseg.onnx": "天空分割 SkySeg"}
DIRECT = {
    "filter-skin-v5.0.0": {"v50-128x224.onnx", "v50-224x128.onnx"},
    SCENES: set(SCENE_NAMES),
}


def check(ok, reason):
    if not ok:
        raise ValueError(reason)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def public_model(row):
    fmt, label = row["format"], row["family"]
    check(fmt in ARCHIVES, "unsupported format")
    check(re.fullmatch(r"[0-9a-f]{64}", row["original"]), "bad source identity")
    check(row["id"] == fmt + "-" + row["original"][:10], "model ID mismatch")
    check(re.fullmatch(r"[A-Za-z0-9 .·×→、\u4e00-\u9fff]{1,96}", label), "unsafe label")
    check(re.search(r"[\u4e00-\u9fff]", label), "expected localized family")
    check(row["status"] in {"validated", "experimental", "portable", "calibrated"}, "bad status")
    check(row["group"] in {"body", "skin", "face", "video", "vision", "export", "pytorch"}, "bad group")
    return dict(id=row["id"], format=fmt, label=label, group=row["group"], status=row["status"])


def read_asset(directory, name, pins):
    path = directory / name
    check(path.is_file() and not path.is_symlink(), "missing or linked asset")
    hasher = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            hasher.update(chunk)
    sha = hasher.hexdigest()
    check(sha == pins[name], "release checksum mismatch")
    return dict(name=name, tag=directory.name, sha256=sha, bytes=path.stat().st_size)


def compressed_member(handle, info, asset, expected):
    name = info.filename
    check(info.compress_type == zipfile.ZIP_DEFLATED and info.flag_bits == 0, "unsupported ZIP method")
    check(0 < info.compress_size <= 128 * 1024 * 1024, "unsafe compressed length")
    check(re.fullmatch(r"[A-Za-z0-9_./+-]{1,240}", name), "unsafe member")
    check(all(part not in {"", ".", ".."} for part in name.split("/")), "unsafe path")
    check(0 < info.file_size == expected["bytes"] <= 128 * 1024 * 1024, "bad member length")
    handle.seek(info.header_offset)
    header = handle.read(30)
    check(len(header) == 30 and header[:4] == b"PK\x03\x04", "invalid local header")
    check(struct.unpack_from("<HH", header, 6) == (0, 8), "inconsistent ZIP flags/method")
    name_size, extra_size = struct.unpack_from("<HH", header, 26)
    check(handle.read(name_size) == name.encode("ascii"), "local member name mismatch")
    offset = info.header_offset + 30 + name_size + extra_size
    handle.seek(offset)
    compressed = handle.read(info.compress_size)
    check(len(compressed) == info.compress_size, "truncated ZIP member")
    inflater = zlib.decompressobj(-15)
    data = inflater.decompress(compressed, info.file_size + 1)
    check(inflater.eof and not inflater.unused_data, "bad DEFLATE boundary")
    check(len(data) == info.file_size and zlib.crc32(data) == info.CRC, "corrupt ZIP member")
    sha = digest(data)
    check(sha == expected["storedSha256"], "stored digest mismatch")
    entry = dict(sha256=sha, bytes=len(data), asset=asset, member=name,
                 offset=offset, compressedBytes=info.compress_size)
    return entry, data


def inspect_zip(directory, name, objects, members):
    selected = {key: obj for key, obj in objects.items() if obj["archive"] == name}
    with (directory / name).open("rb") as handle, zipfile.ZipFile(handle) as archive:
        names = archive.namelist()
        check(len(names) == len(set(names)) and set(names) == selected.keys(), "ZIP inventory mismatch")
        for key, obj in selected.items():
            if name == "qcut-support.zip" and key != CONTRACT:
                continue
            entry, data = compressed_member(handle, archive.getinfo(key), name, obj)
            if key == CONTRACT:
                contract = json.loads(data)
                check(contract["artifact"] == "model.onnx" and not contract["external_data"], "bad shot contract")
                check(contract["artifact_sha256"] == objects[SHOT + "model.onnx"]["storedSha256"], "wrong shot graph")
                check(contract["inputs"]["frames"]["shape"] == [7, 3, 96, 96], "wrong shot window")
            members[key] = (obj["sha256"], entry)


def release_assets(directory, members):
    pins = {}
    for line in (directory / "SHA256SUMS").read_text(encoding="utf-8").splitlines():
        sha, name = line.split()
        check(name not in pins and re.fullmatch(r"[0-9a-f]{64}", sha), "invalid checksum entry")
        pins[name] = sha
    read_asset(directory, "manifest.json", pins)
    manifest = json.loads((directory / "manifest.json").read_bytes())
    check(manifest["release"] == directory.name, "release tag mismatch")
    if "objects" in manifest:
        objects = {obj["member"]: obj for obj in manifest["objects"]}
        check(len(objects) == len(manifest["objects"]), "duplicate archive member")
        names = set(ARCHIVES.values()) | {"qcut-support.zip"}
        check(set(manifest["archives"]) == names, "unexpected release archives")
        for name in sorted(names):
            yield read_asset(directory, name, pins)
            inspect_zip(directory, name, objects, members)
    else:
        check({obj["name"] for obj in manifest["models"]} == DIRECT.get(directory.name), "unexpected direct models")
        for obj in sorted(manifest["models"], key=lambda item: item["name"]):
            name = obj["name"]
            asset = read_asset(directory, name, pins)
            check(asset["sha256"] == obj["sha256"] and asset["bytes"] == obj["bytes"], "wrong direct model")
            entry = dict(sha256=asset["sha256"], bytes=asset["bytes"], asset=name, member="")
            members[name] = (asset["sha256"], entry)
            yield asset


def build(catalog, archives):
    rows = json.loads(catalog.read_bytes())["models"]
    assets, members = [], {}
    tags_in_catalog = {row["release"] for row in rows}
    for tag in sorted(tags_in_catalog - {SCENES}) + [SCENES]:
        check(re.fullmatch(r"[a-z][a-z0-9.-]{1,64}", tag), "unexpected tag")
        assets.extend(release_assets(archives / tag, members))
    # The original conversion catalog predates the standalone scene release.
    if SCENES not in tags_in_catalog:
        for name, family in SCENE_NAMES.items():
            sha, entry = members[name]
            rows.append(dict(id="onnx-" + sha[:10], family=family, group="vision", format="onnx",
                             status="experimental", original=sha, digest=sha, bytes=entry["bytes"],
                             member=name, release=SCENES))
    models = [public_model(row) for row in rows]
    check(len({m["id"] for m in models}) == len(rows), "duplicate model ID")
    tags = {asset["name"]: asset["tag"] for asset in assets}
    check(len(tags) == len(assets), "ambiguous archive tags")
    _, contract = members.pop(CONTRACT)
    support = [dict(id="shot-contract", **contract)]
    for row, public in zip(rows, models):
        original, entry = members.pop(row["member"])
        check(original == row["original"], "catalog ID does not match release")
        expected = ARCHIVES[row["format"]] if entry["member"] else row["member"]
        check(entry["asset"] == expected == row.get("zip", row["member"]), "wrong model asset")
        check(tags[expected] == row["release"], "wrong release tag")
        check(row["member"].endswith("." + row["format"]), "format mismatch")
        check(row["digest"] == entry["sha256"] and row["bytes"] == entry["bytes"], "catalog mismatch")
        public.update(entry)
    check(not members, "catalog does not cover all models")
    check(sum(map(len, DIRECT.values())) + len(set(ARCHIVES.values())) + 1 == len(assets), "incomplete release set")
    return dict(models=models, assets=assets, support=support)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--catalog", type=Path, required=True)
    parser.add_argument("--archives", type=Path, required=True)
    args = parser.parse_args()
    registry = build(args.catalog, args.archives)
    sys.stdout.buffer.write((json.dumps(registry, ensure_ascii=False, indent="\t") + "\n").encode("utf-8"))


if __name__ == "__main__":
    main()
