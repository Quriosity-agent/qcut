"""Use the shared photo pack for CPU video without altering Swing's fallback."""
import hashlib
import os
from pathlib import Path
import runpy


PHOTO_SOURCE = Path(__file__).resolve().parents[2] / 'body-photo' / 'body'
PHOTO_DIGESTS = {
    'portable_models.py': '0187abdb4e7931f87dd6d0566aec0145828cb99b7912f13455800583d568451d',
    'portable-models.json': '52270f5a2dd931b6c28bf5f0b77f0757d7c198cfee06ae21e7848dec0aaac2bb',
}


def video_networks(*, runtime, load_networks):
    root = os.environ.get('QCUT_BODY_VIDEO_SKELETON_ROOT')
    if root is None or 'QCUT_BODY_SKELETON_BACKEND' in os.environ:
        return load_networks(runtime=runtime)
    folder = Path(root)
    if not folder.is_absolute() or folder.is_symlink() or not folder.is_dir():
        raise ValueError('managed video skeleton requires an absolute model directory')

    # Only app sources are executable. The private model directory contains data only.
    for name, digest in PHOTO_DIGESTS.items():
        source = PHOTO_SOURCE / name
        if source.is_symlink() or hashlib.sha256(source.read_bytes()).hexdigest() != digest:
            raise ValueError(f'body video loader integrity failed: {name}')
    loader = runpy.run_path(str(PHOTO_SOURCE / 'portable_models.py'))
    loader['verify_models'](runtime=folder)
    return loader['load_skeleton'](runtime=folder)
