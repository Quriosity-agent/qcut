"""Build bundled, texture-free transition graphs and verify them with the staged host."""

import argparse
import json
from pathlib import Path
import subprocess
import sys
import tempfile

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "research/independent-transitions"))
from import_ae_media import CATALOG, HEADER_SIZE, compile_pack, is_asset_free


def check_entries(folder, expected):
    if folder.is_symlink() or not folder.is_dir():
        raise ValueError(f"Invalid graph directory: {folder}")
    for path in folder.iterdir():
        if path.name not in expected or path.is_symlink() or not path.is_file():
            raise ValueError(f"Unexpected file in bundled graphs: {path}")


def check_graph(path, recipe):
    data = path.read_bytes()
    header = f"QCUTAE1 {recipe['id']} {recipe['packageHash']} {len(data)}".encode("ascii")
    body = data[HEADER_SIZE:]
    fields = body.partition(b"\n")[0].split()
    if (data[:HEADER_SIZE] != header.ljust(HEADER_SIZE - 1) + b"\n" or
            len(fields) != 5 or fields[2] != b"graph" or fields[4] != b"0" or
            not body.replace(b"\n", b"").decode("ascii").isprintable()):
        raise ValueError(f"Invalid texture-free graph: {path}")


def stage_graphs(host):
    host = host.absolute()
    output = host.parent / "transition-graphs"
    if host.parent.is_symlink() or host.is_symlink() or not host.is_file():
        raise ValueError(f"Invalid transition host: {host}")
    recipes = [row for row in json.loads(CATALOG.read_text(encoding="utf8")) if is_asset_free(row)]
    names = [row["id"] for row in recipes]
    expected = {name + ".qcae" for name in names}
    if not names or len(names) != len(expected):
        raise ValueError("Expected unique asset-free transition recipes")

    with tempfile.TemporaryDirectory(prefix=".qcut-graphs-", dir=host.parent.parent) as scratch:
        packs = Path(scratch) / "packs"
        for row in recipes:
            path = compile_pack(row, None, packs)
            check_graph(path, row)
            path.chmod(0o644)

        # A developer's imported media must never satisfy the release probe.
        subprocess.run([host, "--check-presets", *names], cwd=scratch, timeout=60, check=True,
                       env={"HOME": scratch, "QCUT_TRANSITION_MEDIA_ROOT": str(packs)})
        check_entries(packs, expected)
        output.mkdir(exist_ok=True)
        check_entries(output, expected)
        for name in expected:
            (packs / name).replace(output / name)
        check_entries(output, expected)
    print(f"Staged {len(names)} independent transition graphs in {output}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--host", type=Path, required=True)
    stage_graphs(parser.parse_args().host)
