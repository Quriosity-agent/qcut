"""Resolve externally installed private data without relocating model bytes."""
import os
from pathlib import Path


RUNTIME_ENV = "QCUT_BODY_PHOTO_RUNTIME_ROOT"
SKELETON_ENV = "QCUT_BODY_PHOTO_SKELETON_ROOT"


def _external_root(*, supplied):
    root = Path(supplied)
    if not root.is_absolute() or not root.is_dir():
        raise ValueError("external body photo runtime must be an existing absolute directory")
    if any(parent.is_symlink() for parent in (root, *root.parents)):
        raise ValueError("external body photo runtime cannot use symlink directories")
    return root


def runtime_root(*, body_root):
    supplied = os.environ.get(RUNTIME_ENV)
    return _external_root(supplied=supplied) if supplied is not None else Path(body_root).parent / "runtime"


def skeleton_root(*, body_root):
    supplied = os.environ.get(SKELETON_ENV)
    if supplied is not None:
        return _external_root(supplied=supplied)
    return runtime_root(body_root=body_root) / "body-portable"
